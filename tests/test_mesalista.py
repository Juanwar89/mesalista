"""Integrity, security hygiene, QR matrix validation, and Headless Chromium E2E tests for MesaLista."""

from __future__ import annotations

import functools
import http.server
import json
import re
import shutil
import socketserver
import struct
import subprocess
import tempfile
import threading
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def find_chromium_binary() -> str | None:
    candidates = [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    ]
    for path in candidates:
        if Path(path).is_file():
            return path
    for cmd in ("chrome", "google-chrome", "chromium", "msedge"):
        found = shutil.which(cmd)
        if found:
            return found
    return None


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:  # noqa: A002
        return


class ReusableTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def run_headless_dom(browser_bin: str, url: str) -> str:
    with tempfile.TemporaryDirectory() as profile_dir:
        cmd = [
            browser_bin,
            "--headless=new",
            "--no-sandbox",
            "--disable-gpu",
            "--no-first-run",
            "--no-default-browser-check",
            "--window-size=412,915",
            f"--user-data-dir={profile_dir}",
            "--virtual-time-budget=9000",
            "--dump-dom",
            url,
        ]
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=25,
            check=False,
        )
        return proc.stdout


E2E_RUNNER_SCRIPT = r"""
(async function () {
  const report = { assertions: [], errors: [] };
  function check(name, cond, detail) {
    report.assertions.push({ name: name, ok: Boolean(cond), detail: detail || "" });
    if (!cond) report.errors.push(name + (detail ? " -> " + detail : ""));
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  try {
    await wait(150);

    // 1. URL personalization applied (?negocio=Asadero+La+Brasa&wa=573119998877&domicilio=4000)
    check(
      "URL_personalizes_business_name",
      document.getElementById("bizNameHeading").textContent === "Asadero La Brasa",
      document.getElementById("bizNameHeading").textContent
    );

    // 2. Add 2 dishes from Menu & check floating cart + WhatsApp message formatting
    const addBtns = document.querySelectorAll("#menuGrid .btn-primary");
    check("Menu_renders_dishes", addBtns.length >= 8, "buttons=" + addBtns.length);
    addBtns[0].click(); // Almuerzo $15.000
    addBtns[2].click(); // Churrasco $28.000
    await wait(50);

    check(
      "Floating_cart_shows_total",
      !document.getElementById("floatingCartBar").classList.contains("is-hidden") &&
        document.getElementById("floatingCartTotal").textContent === "$ 43.000",
      document.getElementById("floatingCartTotal").textContent
    );

    document.getElementById("openCartDrawerBtn").click();
    document.getElementById("custNameInput").value = "Carlos Ruiz";
    document.getElementById("custAddressInput").value = "Barrio El Centro";
    const waText = window.MesaListaApp.buildWhatsAppOrderText();
    check(
      "WhatsApp_order_includes_total_and_delivery",
      waText.includes("Asadero La Brasa") &&
        waText.includes("47.000") &&
        waText.includes("Carlos Ruiz"),
      waText
    );
    document.getElementById("closeCartModalBtn").click();

    // 3. Offline QR code SVG generated with valid finder patterns & non-trivial path
    document.getElementById("openQrModalBtn").click();
    await wait(50);
    const qrSvg = document.querySelector("#qrSvgMount svg");
    const qrPath = qrSvg ? qrSvg.querySelector("path") : null;
    const qrMat = window.MesaListaQR.generateMatrix(document.getElementById("shareableUrlInput").value);
    check(
      "Offline_QR_generated_valid_matrix",
      Boolean(qrSvg && qrPath && qrPath.getAttribute("d").length > 500 && qrMat.size >= 29 && qrMat.matrix[0][0] === 1 && qrMat.matrix[3][3] === 1),
      "size=" + (qrMat ? qrMat.size : 0)
    );
    document.getElementById("closeQrModalBtn").click();

    // 4. Offline Tables POS workflow: Open Mesa 2 -> add dishes -> Efectivo change -> Cash Register
    document.getElementById("tabTablesBtn").click();
    await wait(50);
    const tableCards = document.querySelectorAll("#tablesGrid .table-card");
    tableCards[1].click(); // Mesa 2
    await wait(50);
    const quickDishes = document.querySelectorAll("#posQuickDishes .quick-dish-btn");
    quickDishes[0].click(); // $15.000
    quickDishes[0].click(); // $30.000
    await wait(40);
    document.getElementById("tableCashReceived").value = "50000";
    document.getElementById("tableCashReceived").dispatchEvent(new Event("input"));
    check(
      "Table_change_calculator_exact",
      document.getElementById("tableTotalDisplay").textContent === "$ 30.000" &&
        document.getElementById("tableChangeDisplay").textContent === "$ 20.000",
      document.getElementById("tableChangeDisplay").textContent
    );

    document.getElementById("confirmTablePayBtn").click();
    await wait(50);

    // 5. Fiado workflow on Mesa 3 -> settle in Cash View
    document.querySelectorAll("#tablesGrid .table-card")[2].click();
    await wait(40);
    document.querySelectorAll("#posQuickDishes .quick-dish-btn")[1].click(); // $26.000
    document.querySelector('#tablePayMethods [data-pay="Fiado"]').click();
    document.getElementById("tableFiadoName").value = "Don Pedro";
    document.getElementById("confirmTablePayBtn").click();
    await wait(50);

    document.getElementById("tabCashBtn").click();
    await wait(50);
    check(
      "Cash_KPIs_reflect_sale_and_fiado",
      document.getElementById("kpiTotalSales").textContent === "$ 30.000" &&
        document.getElementById("kpiFiadosPending").textContent === "$ 26.000",
      "sales=" + document.getElementById("kpiTotalSales").textContent + ", fiados=" + document.getElementById("kpiFiadosPending").textContent
    );

    // Settle fiado via Nequi
    document.querySelector("#fiadosList .btn-blue").click();
    await wait(50);
    check(
      "Fiado_settled_updates_digital_and_total",
      document.getElementById("kpiTotalSales").textContent === "$ 56.000" &&
        document.getElementById("kpiDigitalSales").textContent === "$ 26.000" &&
        document.getElementById("kpiFiadosPending").textContent === "$ 0",
      "total=" + document.getElementById("kpiTotalSales").textContent
    );
  } catch (err) {
    report.errors.push("Exception: " + (err && err.stack ? err.stack : String(err)));
  }

  report.ok = report.errors.length === 0;
  const pre = document.createElement("pre");
  pre.id = "mlTestReport";
  pre.textContent = JSON.stringify(report);
  document.body.appendChild(pre);
})();
"""


class MesaListaTestCase(unittest.TestCase):
    def test_security_hygiene_and_pwa_assets(self) -> None:
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        self.assertIsNone(re.search(r"<script(?![^>]*\bsrc=)[^>]*>", html, re.I))
        self.assertIsNone(re.search(r"\son[a-z]+\s*=", html, re.I))
        self.assertIsNone(re.search(r"\sstyle\s*=", html, re.I))

        for js_file in [ROOT / "sw.js", ROOT / "assets" / "qr.js", ROOT / "assets" / "app.js"]:
            src = js_file.read_text(encoding="utf-8")
            for forbidden in ("innerHTML", "outerHTML", "insertAdjacentHTML", "document.write(", "eval(", "new Function("):
                self.assertNotIn(forbidden, src, f"Forbidden '{forbidden}' in {js_file}")

        manifest = json.loads((ROOT / "manifest.webmanifest").read_text(encoding="utf-8"))
        self.assertEqual(manifest["display"], "standalone")
        for icon in manifest["icons"]:
            icon_path = (ROOT / icon["src"]).resolve()
            self.assertTrue(icon_path.is_file(), f"Missing icon {icon_path}")
            data = icon_path.read_bytes()
            self.assertEqual(data[:8], b"\x89PNG\r\n\x1a\n")
            w, h = struct.unpack(">II", data[16:24])
            expected = int(icon["sizes"].split("x")[0])
            self.assertEqual((w, h), (expected, expected))

    def test_headless_chromium_full_restaurant_flow(self) -> None:
        browser = find_chromium_binary()
        if not browser:
            self.skipTest("Chrome/Edge not installed")

        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            shutil.copytree(ROOT / "assets", work / "assets")
            shutil.copy2(ROOT / "manifest.webmanifest", work / "manifest.webmanifest")
            shutil.copy2(ROOT / "sw.js", work / "sw.js")
            (work / "_runner.js").write_text(E2E_RUNNER_SCRIPT, encoding="utf-8")
            idx = (ROOT / "index.html").read_text(encoding="utf-8")
            idx = re.sub(r'<script[^>]*gc\.zgo\.at[^>]*></script>', "", idx)
            (work / "index_e2e.html").write_text(
                idx.replace("</body>", '  <script src="./_runner.js"></script>\n</body>'),
                encoding="utf-8",
            )

            handler = functools.partial(QuietHandler, directory=str(work))
            httpd = ReusableTCPServer(("127.0.0.1", 0), handler)
            port = httpd.server_address[1]
            t = threading.Thread(target=httpd.serve_forever, daemon=True)
            t.start()
            try:
                url = (
                    f"http://127.0.0.1:{port}/index_e2e.html"
                    "?negocio=Asadero+La+Brasa&wa=573119998877&domicilio=4000"
                )
                dom = run_headless_dom(browser, url)
                match = re.search(r'<pre id="mlTestReport">(.*?)</pre>', dom, re.S)
                self.assertIsNotNone(match, f"Missing report:\n{dom[:1200]}")
                raw = (
                    match.group(1)
                    .replace("&quot;", '"')
                    .replace("&amp;", "&")
                    .replace("&lt;", "<")
                    .replace("&gt;", ">")
                )
                rep = json.loads(raw)
                self.assertTrue(rep["ok"], f"MesaLista E2E failures:\n{json.dumps(rep, indent=2, ensure_ascii=False)}")
                self.assertEqual(len(rep["assertions"]), 8)
            finally:
                httpd.shutdown()
                httpd.server_close()


if __name__ == "__main__":
    unittest.main()
