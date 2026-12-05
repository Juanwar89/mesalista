(function (global) {
  "use strict";

  const STORAGE_KEY = "mesalista_state_v1";

  const DEFAULT_CONFIG = {
    name: "Asadero El Fogón Chairense",
    city: "Cartagena del Chairá, Caquetá",
    tagline: "Sabor al carbón, almuerzos ejecutivos y domicilios rápidos",
    whatsapp: "573001234567",
    nequi: "300 123 4567",
    deliveryFee: 3000,
    tableCount: 8
  };

  const DEFAULT_MENU = [
    {
      id: "d1",
      name: "Almuerzo Ejecutivo del Día",
      category: "Almuerzos",
      price: 15000,
      desc: "Sopa, arroz, ensalada, tajada, proteína a elección (res, cerdo o pollo) y jugo del día.",
      available: true
    },
    {
      id: "d2",
      name: "Cachama Frita con Patacón",
      category: "Almuerzos",
      price: 26000,
      desc: "Cachama entera dorada, patacones crocantes, arroz blanco, ensalada fresca y limón.",
      available: true
    },
    {
      id: "d3",
      name: "Churrasco al Carbón (300g)",
      category: "Asados",
      price: 28000,
      desc: "Corte jugoso a la parrilla con chimichurri de la casa, papa salada, yuca y arepa.",
      available: true
    },
    {
      id: "d4",
      name: "Pechuga a la Plancha",
      category: "Asados",
      price: 22000,
      desc: "Pechuga marinada con finas hierbas, papas a la francesa y ensalada dulce.",
      available: true
    },
    {
      id: "d5",
      name: "Costillas BBQ al Carbón",
      category: "Asados",
      price: 27000,
      desc: "Costillas de cerdo glaseadas lentamente, acompañadas de papa criolla y arepa.",
      available: true
    },
    {
      id: "d6",
      name: "Hamburguesa Artesanal Especial",
      category: "Comida Rápida",
      price: 16000,
      desc: "Carne 150g a la parrilla, queso doble crema, tocineta, vegetales frescos y papas.",
      available: true
    },
    {
      id: "d7",
      name: "Salchipapa Mixta para 2",
      category: "Comida Rápida",
      price: 22000,
      desc: "Papa criolla y francesa, salchicha ranchera, pollo desmechado, queso y salsas.",
      available: true
    },
    {
      id: "d8",
      name: "Limonada Natural / Cerezada",
      category: "Bebidas",
      price: 5000,
      desc: "Vaso grande bien frío preparado al instante.",
      available: true
    },
    {
      id: "d9",
      name: "Jugo Natural en Leche",
      category: "Bebidas",
      price: 6000,
      desc: "Mora, maracuyá, lulo o guanábana recién licuado.",
      available: true
    },
    {
      id: "d10",
      name: "Gaseosa Personal 400ml",
      category: "Bebidas",
      price: 4000,
      desc: "Coca-Cola, Colombiana, Premio o Manzana bien fría.",
      available: true
    },
    {
      id: "d11",
      name: "Porción de Patacón con Hogao",
      category: "Adicionales",
      price: 6000,
      desc: "4 patacones recién fritos con hogao criollo y suero.",
      available: true
    }
  ];

  function createEmptyTables(count) {
    const total = Math.max(2, Math.min(20, Number(count) || 8));
    const map = {};
    for (let i = 1; i <= total; i += 1) {
      map["mesa-" + i] = {
        id: "mesa-" + i,
        name: "Mesa " + i,
        status: "free", // "free" | "kitchen" | "served"
        items: {},
        note: "",
        openedAt: null
      };
    }
    map["llevar"] = {
      id: "llevar",
      name: "Para Llevar / Domicilio",
      status: "free",
      items: {},
      note: "",
      openedAt: null
    };
    return map;
  }

  function defaultState() {
    return {
      config: Object.assign({}, DEFAULT_CONFIG),
      menu: DEFAULT_MENU.map((d) => Object.assign({}, d)),
      tables: createEmptyTables(DEFAULT_CONFIG.tableCount),
      sales: [],
      fiados: []
    };
  }

  function loadPersistedState() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return defaultState();
      const base = defaultState();
      base.config = Object.assign({}, DEFAULT_CONFIG, parsed.config || {});
      if (Array.isArray(parsed.menu) && parsed.menu.length > 0) {
        base.menu = parsed.menu;
      }
      base.tables =
        parsed.tables && typeof parsed.tables === "object"
          ? parsed.tables
          : createEmptyTables(base.config.tableCount);
      base.sales = Array.isArray(parsed.sales) ? parsed.sales : [];
      base.fiados = Array.isArray(parsed.fiados) ? parsed.fiados : [];
      return base;
    } catch (_err) {
      return defaultState();
    }
  }

  const appData = loadPersistedState();

  const ui = {
    activeTab: "menu",
    category: "Todos",
    menuSearch: "",
    cart: {}, // dishId -> qty
    deliveryMode: "domicilio", // "domicilio" | "recoger" | "mesa"
    custPayMethod: "Efectivo",
    selectedTableId: null,
    posDishSearch: "",
    tablePayMethod: "Efectivo",
    splitBy: 0,
    toastTimer: null
  };

  function persist() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
    } catch (_err) {
      // Ignore storage quota errors gracefully
    }
  }

  function applyUrlOverrides() {
    if (!global.location || !global.location.search) return;
    const params = new URLSearchParams(global.location.search);
    let changed = false;
    const negocio = params.get("negocio");
    const wa = params.get("wa");
    const ciudad = params.get("ciudad");
    const domicilio = params.get("domicilio");
    const nequi = params.get("nequi");
    const lema = params.get("lema");

    if (negocio && negocio.trim()) {
      appData.config.name = negocio.trim().slice(0, 60);
      changed = true;
    }
    if (wa && wa.replace(/\D/g, "").length >= 7) {
      appData.config.whatsapp = wa.replace(/\D/g, "");
      changed = true;
    }
    if (ciudad && ciudad.trim()) {
      appData.config.city = ciudad.trim().slice(0, 50);
      changed = true;
    }
    if (domicilio !== null && domicilio !== "" && !Number.isNaN(Number(domicilio))) {
      appData.config.deliveryFee = Math.max(0, Math.round(Number(domicilio)));
      changed = true;
    }
    if (nequi && nequi.trim()) {
      appData.config.nequi = nequi.trim().slice(0, 30);
      changed = true;
    }
    if (lema && lema.trim()) {
      appData.config.tagline = lema.trim().slice(0, 90);
      changed = true;
    }
    if (changed) {
      persist();
    }
  }

  function byId(id) {
    return document.getElementById(id);
  }

  function clearEl(node) {
    while (node && node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach((k) => {
        const v = attrs[k];
        if (v === undefined || v === null) return;
        if (k === "className") node.className = v;
        else if (k === "textContent") node.textContent = String(v);
        else if (k.startsWith("on") && typeof v === "function") {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        } else {
          node.setAttribute(k, String(v));
        }
      });
    }
    if (Array.isArray(children)) {
      children.forEach((child) => {
        if (child === null || child === undefined) return;
        if (typeof child === "string") {
          node.appendChild(document.createTextNode(child));
        } else {
          node.appendChild(child);
        }
      });
    }
    return node;
  }

  function formatCOP(amount) {
    const n = Math.round(Number(amount) || 0);
    const sign = n < 0 ? "-" : "";
    const absStr = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return sign + "$ " + absStr;
  }

  function showToast(msg) {
    const box = byId("toastEl");
    if (!box) return;
    box.textContent = msg;
    box.classList.remove("is-hidden");
    if (ui.toastTimer) clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(() => {
      box.classList.add("is-hidden");
    }, 2400);
  }

  function findDish(dishId) {
    return appData.menu.find((d) => d.id === dishId) || null;
  }

  function computeItemsTotal(itemsMap) {
    let total = 0;
    let count = 0;
    Object.keys(itemsMap || {}).forEach((id) => {
      const qty = Number(itemsMap[id]) || 0;
      if (qty <= 0) return;
      const dish = findDish(id);
      if (!dish) return;
      total += dish.price * qty;
      count += qty;
    });
    return { total, count };
  }

  function buildShareableUrl() {
    const base =
      global.location && global.location.origin && global.location.origin !== "null"
        ? global.location.origin + global.location.pathname
        : "https://juanwar89.github.io/mesalista/";
    const params = new URLSearchParams();
    params.set("negocio", appData.config.name);
    if (appData.config.whatsapp) params.set("wa", appData.config.whatsapp);
    if (appData.config.city) params.set("ciudad", appData.config.city);
    if (appData.config.deliveryFee) {
      params.set("domicilio", String(appData.config.deliveryFee));
    }
    return base + "?" + params.toString();
  }

  function buildWhatsAppOrderText() {
    const subtotalInfo = computeItemsTotal(ui.cart);
    const fee =
      ui.deliveryMode === "domicilio" ? Number(appData.config.deliveryFee) || 0 : 0;
    const grandTotal = subtotalInfo.total + fee;

    const lines = [];
    lines.push("Hola *" + appData.config.name + "*, quiero hacer este pedido:");
    lines.push("");

    Object.keys(ui.cart).forEach((id) => {
      const qty = Number(ui.cart[id]) || 0;
      const dish = findDish(id);
      if (!dish || qty <= 0) return;
      lines.push(
        "• " + qty + "x " + dish.name + " (" + formatCOP(dish.price * qty) + ")"
      );
    });

    lines.push("");
    lines.push("Subtotal: " + formatCOP(subtotalInfo.total));
    if (ui.deliveryMode === "domicilio") {
      lines.push("Domicilio: " + formatCOP(fee));
    }
    lines.push("*TOTAL: " + formatCOP(grandTotal) + "*");
    lines.push("");

    const custName = (byId("custNameInput").value || "").trim();
    const custAddr = (byId("custAddressInput").value || "").trim();
    const custTable = (byId("custTableInput").value || "").trim();
    const custCash = (byId("custCashInput").value || "").trim();
    const custNotes = (byId("custNotesInput").value || "").trim();

    const modeLabel =
      ui.deliveryMode === "domicilio"
        ? "Domicilio"
        : ui.deliveryMode === "mesa"
        ? "Consumo en mesa"
        : "Recoger en el local";
    lines.push("Modalidad: " + modeLabel);
    if (custName) lines.push("Cliente: " + custName);
    if (ui.deliveryMode === "domicilio" && custAddr) {
      lines.push("Dirección: " + custAddr);
    }
    if (ui.deliveryMode === "mesa" && custTable) {
      lines.push("Mesa: " + custTable);
    }
    lines.push("Pago: " + ui.custPayMethod);
    if (ui.custPayMethod === "Efectivo" && custCash) {
      lines.push("Paga con: " + custCash);
    }
    if (custNotes) {
      lines.push("Notas: " + custNotes);
    }

    return lines.join("\n");
  }

  function buildWhatsAppUrl(phoneDigits, text) {
    const cleanPhone = String(phoneDigits || "").replace(/\D/g, "");
    return "https://wa.me/" + cleanPhone + "?text=" + encodeURIComponent(text);
  }

  async function copyToClipboard(text, successMsg) {
    try {
      if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
        await global.navigator.clipboard.writeText(text);
        showToast(successMsg || "Copiado al portapapeles");
        return true;
      }
    } catch (_err) {
      // Fall through to textarea fallback
    }
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "readonly");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
      showToast(successMsg || "Copiado al portapapeles");
      return true;
    } catch (_err2) {
      showToast("No se pudo copiar automáticamente");
      return false;
    }
  }

  function updateOnlineBadge() {
    const pill = byId("offlineStatusPill");
    if (!pill) return;
    const offline =
      typeof global.navigator !== "undefined" && global.navigator.onLine === false;
    pill.textContent = offline
      ? "Sin internet (modo offline activo)"
      : "Funciona sin internet";
  }

  function renderHeader() {
    document.title = appData.config.name + " — MesaLista";
    byId("bizNameHeading").textContent = appData.config.name;
    byId("bizCityBadge").textContent = appData.config.city;
    byId("bizTagline").textContent = appData.config.tagline;
    byId("bizDeliveryInfo").textContent =
      "Domicilio local: " +
      formatCOP(appData.config.deliveryFee) +
      " · Pagos: Efectivo, Nequi y Daviplata";

    let occupiedCount = 0;
    Object.keys(appData.tables).forEach((tid) => {
      const tb = appData.tables[tid];
      if (tb && computeItemsTotal(tb.items).count > 0) {
        occupiedCount += 1;
      }
    });
    byId("occupiedTablesBadge").textContent = String(occupiedCount);

    const pendingFiados = appData.fiados.filter((f) => !f.paid).length;
    const fBadge = byId("fiadosCountBadge");
    fBadge.textContent = String(pendingFiados);
    fBadge.classList.toggle("is-hidden", pendingFiados === 0);
  }

  function renderTabs() {
    const tabMap = {
      menu: { btn: "tabMenuBtn", view: "viewMenu" },
      tables: { btn: "tabTablesBtn", view: "viewTables" },
      cash: { btn: "tabCashBtn", view: "viewCash" }
    };
    Object.keys(tabMap).forEach((key) => {
      const active = ui.activeTab === key;
      const btn = byId(tabMap[key].btn);
      const view = byId(tabMap[key].view);
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
      view.classList.toggle("is-hidden", !active);
    });
    renderFloatingCart();
  }

  function renderMenuView() {
    const categories = ["Todos"];
    appData.menu.forEach((d) => {
      if (d.category && !categories.includes(d.category)) {
        categories.push(d.category);
      }
    });

    const catRow = byId("categoryPills");
    clearEl(catRow);
    categories.forEach((cat) => {
      catRow.appendChild(
        el("button", {
          type: "button",
          className: "cat-pill" + (ui.category === cat ? " is-active" : ""),
          textContent: cat,
          onClick: () => {
            ui.category = cat;
            renderMenuView();
          }
        })
      );
    });

    const q = ui.menuSearch.trim().toLowerCase();
    const visible = appData.menu.filter((dish) => {
      if (ui.category !== "Todos" && dish.category !== ui.category) return false;
      if (!q) return true;
      return (
        dish.name.toLowerCase().includes(q) ||
        (dish.desc || "").toLowerCase().includes(q) ||
        String(dish.price).includes(q)
      );
    });

    const grid = byId("menuGrid");
    clearEl(grid);
    if (visible.length === 0) {
      grid.appendChild(
        el("div", {
          className: "empty-note",
          textContent: "No hay platos que coincidan con esa búsqueda."
        })
      );
      return;
    }

    visible.forEach((dish) => {
      const qty = Number(ui.cart[dish.id]) || 0;
      const isSoldOut = dish.available === false;

      const actionNode = isSoldOut
        ? el("span", { className: "legend-pill is-free", textContent: "Agotado" })
        : qty === 0
        ? el("button", {
            type: "button",
            className: "btn btn-primary btn-sm",
            textContent: "+ Agregar",
            onClick: () => {
              ui.cart[dish.id] = 1;
              renderMenuView();
              renderFloatingCart();
            }
          })
        : el("div", { className: "qty-control" }, [
            el("button", {
              type: "button",
              className: "qty-btn",
              textContent: "−",
              onClick: () => {
                const next = (ui.cart[dish.id] || 0) - 1;
                if (next <= 0) delete ui.cart[dish.id];
                else ui.cart[dish.id] = next;
                renderMenuView();
                renderFloatingCart();
              }
            }),
            el("span", { className: "qty-num", textContent: String(qty) }),
            el("button", {
              type: "button",
              className: "qty-btn is-add",
              textContent: "+",
              onClick: () => {
                ui.cart[dish.id] = (ui.cart[dish.id] || 0) + 1;
                renderMenuView();
                renderFloatingCart();
              }
            })
          ]);

      grid.appendChild(
        el(
          "article",
          { className: "dish-card" + (isSoldOut ? " is-soldout" : "") },
          [
            el("div", {}, [
              el("span", { className: "dish-cat", textContent: dish.category }),
              el("h3", { className: "dish-name", textContent: dish.name }),
              el("p", { className: "dish-desc", textContent: dish.desc || "" })
            ]),
            el("div", { className: "dish-foot" }, [
              el("span", { className: "dish-price", textContent: formatCOP(dish.price) }),
              actionNode
            ])
          ]
        )
      );
    });
  }

  function renderFloatingCart() {
    const bar = byId("floatingCartBar");
    const { total, count } = computeItemsTotal(ui.cart);
    const shouldShow = ui.activeTab === "menu" && count > 0;
    bar.classList.toggle("is-hidden", !shouldShow);
    if (shouldShow) {
      byId("floatingCartCount").textContent = String(count);
      byId("floatingCartTotal").textContent = formatCOP(total);
    }
  }

  function renderCartModal() {
    const wrap = byId("cartItemsContainer");
    clearEl(wrap);

    const ids = Object.keys(ui.cart).filter((id) => (ui.cart[id] || 0) > 0);
    if (ids.length === 0) {
      wrap.appendChild(
        el("div", { className: "empty-note", textContent: "Tu carrito está vacío." })
      );
    } else {
      ids.forEach((id) => {
        const dish = findDish(id);
        if (!dish) return;
        const qty = ui.cart[id];
        wrap.appendChild(
          el("div", { className: "order-line" }, [
            el("span", { className: "order-line-name", textContent: dish.name }),
            el("div", { className: "qty-control" }, [
              el("button", {
                type: "button",
                className: "qty-btn",
                textContent: "−",
                onClick: () => {
                  const next = qty - 1;
                  if (next <= 0) delete ui.cart[id];
                  else ui.cart[id] = next;
                  renderMenuView();
                  renderFloatingCart();
                  renderCartModal();
                }
              }),
              el("span", { className: "qty-num", textContent: String(qty) }),
              el("button", {
                type: "button",
                className: "qty-btn is-add",
                textContent: "+",
                onClick: () => {
                  ui.cart[id] = qty + 1;
                  renderMenuView();
                  renderFloatingCart();
                  renderCartModal();
                }
              })
            ]),
            el("strong", { textContent: formatCOP(dish.price * qty) })
          ])
        );
      });
    }

    byId("deliveryModeRow")
      .querySelectorAll(".seg-btn")
      .forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.mode === ui.deliveryMode);
      });
    byId("custAddressGroup").classList.toggle("is-hidden", ui.deliveryMode !== "domicilio");
    byId("custTableGroup").classList.toggle("is-hidden", ui.deliveryMode !== "mesa");

    byId("custPayRow")
      .querySelectorAll(".seg-btn")
      .forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.pay === ui.custPayMethod);
      });

    const isDigital =
      ui.custPayMethod === "Nequi" || ui.custPayMethod === "Daviplata";
    const nequiBox = byId("nequiHintBox");
    nequiBox.classList.toggle("is-hidden", !isDigital);
    if (isDigital) {
      nequiBox.textContent =
        "Cuenta " +
        ui.custPayMethod +
        " de " +
        appData.config.name +
        ": " +
        (appData.config.nequi || "Confirmar por WhatsApp");
    }
    byId("custCashNoteGroup").classList.toggle(
      "is-hidden",
      ui.custPayMethod !== "Efectivo"
    );

    const { total } = computeItemsTotal(ui.cart);
    const fee =
      ui.deliveryMode === "domicilio" ? Number(appData.config.deliveryFee) || 0 : 0;
    byId("cartSubtotalVal").textContent = formatCOP(total);
    byId("cartDeliveryLine").classList.toggle("is-hidden", ui.deliveryMode !== "domicilio");
    byId("cartDeliveryVal").textContent = formatCOP(fee);
    byId("cartGrandTotalVal").textContent = formatCOP(total + fee);
  }

  // ---- TABLES POS ----
  function renderTablesView() {
    const grid = byId("tablesGrid");
    clearEl(grid);

    const tableIds = Object.keys(appData.tables);
    tableIds.forEach((tid) => {
      const tb = appData.tables[tid];
      const { total, count } = computeItemsTotal(tb.items);
      const status = count === 0 ? "free" : tb.status === "served" ? "served" : "kitchen";
      const statusLabel =
        status === "free"
          ? "Libre"
          : status === "served"
          ? "Servida"
          : "En cocina";

      let elapsedText = "Sin pedido";
      if (count > 0) {
        const mins = tb.openedAt
          ? Math.max(1, Math.round((Date.now() - tb.openedAt) / 60000))
          : 1;
        elapsedText = count + " ítem" + (count > 1 ? "s" : "") + " · " + mins + " min";
      }

      const classes = ["table-card", "is-" + status];
      if (ui.selectedTableId === tid) classes.push("is-selected");

      grid.appendChild(
        el(
          "button",
          {
            type: "button",
            className: classes.join(" "),
            onClick: () => {
              ui.selectedTableId = tid;
              ui.splitBy = 0;
              ui.tablePayMethod = "Efectivo";
              byId("tableCashReceived").value = "";
              byId("tableFiadoName").value = "";
              renderTablesView();
            }
          },
          [
            el("span", { className: "table-card-name", textContent: tb.name }),
            el("span", {
              className: "status-pill is-" + status,
              textContent: statusLabel
            }),
            el("span", {
              className: "table-card-total",
              textContent: count > 0 ? formatCOP(total) : "$ 0"
            }),
            el("span", { className: "table-card-meta", textContent: elapsedText })
          ]
        )
      );
    });

    renderTableEditor();
  }

  function updateTableChangeDisplay() {
    const tb = ui.selectedTableId ? appData.tables[ui.selectedTableId] : null;
    if (!tb) return;
    const { total } = computeItemsTotal(tb.items);
    const received = Number(byId("tableCashReceived").value) || 0;
    const change = Math.max(0, received - total);
    byId("tableChangeDisplay").textContent = formatCOP(change);
  }

  function renderTableEditor() {
    const card = byId("tableEditorCard");
    if (!ui.selectedTableId || !appData.tables[ui.selectedTableId]) {
      card.classList.add("is-hidden");
      return;
    }
    card.classList.remove("is-hidden");

    const tb = appData.tables[ui.selectedTableId];
    const { total, count } = computeItemsTotal(tb.items);
    const status = count === 0 ? "free" : tb.status === "served" ? "served" : "kitchen";

    byId("editorTableTitle").textContent = tb.name;
    const stPill = byId("editorStatusPill");
    stPill.className = "status-pill is-" + status;
    stPill.textContent =
      status === "free" ? "Libre" : status === "served" ? "Servida" : "En cocina";

    // Quick dish picker
    const q = ui.posDishSearch.trim().toLowerCase();
    const picker = byId("posQuickDishes");
    clearEl(picker);
    appData.menu
      .filter((d) => d.available !== false)
      .filter((d) => !q || d.name.toLowerCase().includes(q) || d.category.toLowerCase().includes(q))
      .forEach((dish) => {
        picker.appendChild(
          el(
            "button",
            {
              type: "button",
              className: "quick-dish-btn",
              onClick: () => {
                if (!tb.openedAt) tb.openedAt = Date.now();
                if (tb.status === "free") tb.status = "kitchen";
                tb.items[dish.id] = (tb.items[dish.id] || 0) + 1;
                persist();
                renderHeader();
                renderTablesView();
              }
            },
            [
              el("span", { textContent: "+ " + dish.name }),
              el("strong", { textContent: formatCOP(dish.price) })
            ]
          )
        );
      });

    // Order items
    const itemsBox = byId("tableOrderItems");
    clearEl(itemsBox);
    const itemIds = Object.keys(tb.items).filter((id) => (tb.items[id] || 0) > 0);
    if (itemIds.length === 0) {
      itemsBox.appendChild(
        el("div", {
          className: "empty-note",
          textContent: "Toca los platos de la izquierda para agregar a esta mesa."
        })
      );
    } else {
      itemIds.forEach((id) => {
        const dish = findDish(id);
        if (!dish) return;
        const qty = tb.items[id];
        itemsBox.appendChild(
          el("div", { className: "order-line" }, [
            el("span", { className: "order-line-name", textContent: dish.name }),
            el("div", { className: "qty-control" }, [
              el("button", {
                type: "button",
                className: "qty-btn",
                textContent: "−",
                onClick: () => {
                  const next = qty - 1;
                  if (next <= 0) delete tb.items[id];
                  else tb.items[id] = next;
                  if (computeItemsTotal(tb.items).count === 0) {
                    tb.status = "free";
                    tb.openedAt = null;
                  }
                  persist();
                  renderHeader();
                  renderTablesView();
                }
              }),
              el("span", { className: "qty-num", textContent: String(qty) }),
              el("button", {
                type: "button",
                className: "qty-btn is-add",
                textContent: "+",
                onClick: () => {
                  tb.items[id] = qty + 1;
                  persist();
                  renderHeader();
                  renderTablesView();
                }
              })
            ]),
            el("strong", { textContent: formatCOP(dish.price * qty) })
          ])
        );
      });
    }

    byId("tableKitchenNote").value = tb.note || "";
    byId("tableTotalDisplay").textContent = formatCOP(total);
    byId("splitResultText").textContent =
      ui.splitBy > 1 && total > 0
        ? formatCOP(Math.ceil(total / ui.splitBy)) + " c/u"
        : "";

    byId("tablePayMethods")
      .querySelectorAll(".pay-chip")
      .forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.pay === ui.tablePayMethod);
      });

    byId("cashChangeRow").classList.toggle(
      "is-hidden",
      ui.tablePayMethod !== "Efectivo"
    );
    byId("fiadoCustomerRow").classList.toggle(
      "is-hidden",
      ui.tablePayMethod !== "Fiado"
    );
    updateTableChangeDisplay();
  }

  function recordTablePayment() {
    const tb = ui.selectedTableId ? appData.tables[ui.selectedTableId] : null;
    if (!tb) return;
    const { total, count } = computeItemsTotal(tb.items);
    if (count === 0 || total <= 0) {
      showToast("Agrega al menos un plato antes de cobrar.");
      return;
    }

    const itemsSummary = Object.keys(tb.items)
      .filter((id) => (tb.items[id] || 0) > 0)
      .map((id) => {
        const d = findDish(id);
        return d ? tb.items[id] + "x " + d.name : "";
      })
      .filter(Boolean)
      .join(", ");

    const nowIso = new Date().toISOString();

    if (ui.tablePayMethod === "Fiado") {
      const custName = (byId("tableFiadoName").value || "").trim();
      if (!custName) {
        showToast("Escribe el nombre del cliente para anotar el fiado.");
        byId("tableFiadoName").focus();
        return;
      }
      appData.fiados.unshift({
        id: "f_" + Date.now(),
        customer: custName,
        tableName: tb.name,
        total: total,
        items: itemsSummary,
        createdAt: nowIso,
        paid: false,
        paidMethod: null,
        paidAt: null
      });
      showToast("Fiado anotado a " + custName + " (" + formatCOP(total) + ")");
    } else {
      appData.sales.unshift({
        id: "s_" + Date.now(),
        tableName: tb.name,
        method: ui.tablePayMethod,
        total: total,
        items: itemsSummary,
        note: tb.note || "",
        createdAt: nowIso
      });
      showToast("Venta registrada: " + formatCOP(total) + " (" + ui.tablePayMethod + ")");
    }

    // Free the table
    tb.items = {};
    tb.note = "";
    tb.status = "free";
    tb.openedAt = null;
    ui.splitBy = 0;
    byId("tableCashReceived").value = "";
    byId("tableFiadoName").value = "";
    persist();
    renderAll();
  }

  // ---- CASH & FIADOS VIEW ----
  function formatTimeShort(iso) {
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
    } catch (_err) {
      return "";
    }
  }

  function renderCashView() {
    let totalSales = 0;
    let cashSales = 0;
    let digitalSales = 0;
    let fiadosPending = 0;

    appData.sales.forEach((s) => {
      const amt = Number(s.total) || 0;
      totalSales += amt;
      if (s.method === "Efectivo") cashSales += amt;
      else digitalSales += amt;
    });

    appData.fiados.forEach((f) => {
      if (!f.paid) fiadosPending += Number(f.total) || 0;
    });

    byId("kpiTotalSales").textContent = formatCOP(totalSales);
    byId("kpiCashSales").textContent = formatCOP(cashSales);
    byId("kpiDigitalSales").textContent = formatCOP(digitalSales);
    byId("kpiFiadosPending").textContent = formatCOP(fiadosPending);

    // Fiados list
    const fiadosWrap = byId("fiadosList");
    clearEl(fiadosWrap);
    const pendingList = appData.fiados.filter((f) => !f.paid);
    if (pendingList.length === 0) {
      fiadosWrap.appendChild(
        el("div", {
          className: "empty-note",
          textContent: "No hay fiados pendientes por cobrar."
        })
      );
    } else {
      pendingList.forEach((item) => {
        fiadosWrap.appendChild(
          el("div", { className: "record-item" }, [
            el("div", { className: "record-top" }, [
              el("strong", { textContent: item.customer }),
              el("strong", { textContent: formatCOP(item.total) })
            ]),
            el("div", {
              className: "record-meta",
              textContent:
                item.tableName + " · " + formatTimeShort(item.createdAt) + " · " + item.items
            }),
            el("div", { className: "record-actions" }, [
              el("button", {
                type: "button",
                className: "btn btn-emerald btn-xs",
                textContent: "Pagó Efectivo",
                onClick: () => settleFiado(item.id, "Efectivo")
              }),
              el("button", {
                type: "button",
                className: "btn btn-blue btn-xs",
                textContent: "Pagó Nequi",
                onClick: () => settleFiado(item.id, "Nequi")
              }),
              el("button", {
                type: "button",
                className: "btn btn-outline btn-xs",
                textContent: "Recordar WA",
                onClick: () => {
                  const msg =
                    "Hola " +
                    item.customer +
                    ", te saludamos de *" +
                    appData.config.name +
                    "*. Te recordamos tu saldo pendiente de *" +
                    formatCOP(item.total) +
                    "* (" +
                    item.items +
                    "). Puedes pagar en efectivo o al Nequi " +
                    (appData.config.nequi || "") +
                    ". ¡Muchas gracias!";
                  global.open("https://wa.me/?text=" + encodeURIComponent(msg), "_blank", "noopener,noreferrer");
                }
              })
            ])
          ])
        );
      });
    }

    // Sales history
    const salesWrap = byId("salesHistoryList");
    clearEl(salesWrap);
    if (appData.sales.length === 0) {
      salesWrap.appendChild(
        el("div", {
          className: "empty-note",
          textContent: "Aún no hay ventas registradas en este turno."
        })
      );
    } else {
      appData.sales.forEach((sale) => {
        salesWrap.appendChild(
          el("div", { className: "record-item" }, [
            el("div", { className: "record-top" }, [
              el("strong", { textContent: sale.tableName + " · " + sale.method }),
              el("strong", { textContent: formatCOP(sale.total) })
            ]),
            el("div", {
              className: "record-meta",
              textContent: formatTimeShort(sale.createdAt) + " · " + sale.items
            })
          ])
        );
      });
    }
  }

  function settleFiado(fiadoId, payMethod) {
    const target = appData.fiados.find((f) => f.id === fiadoId && !f.paid);
    if (!target) return;
    target.paid = true;
    target.paidMethod = payMethod;
    target.paidAt = new Date().toISOString();

    appData.sales.unshift({
      id: "s_fiado_" + Date.now(),
      tableName: "Abono Fiado: " + target.customer,
      method: payMethod,
      total: target.total,
      items: target.items,
      note: "",
      createdAt: target.paidAt
    });
    persist();
    renderAll();
    showToast("Fiado cobrado en " + payMethod + ": " + formatCOP(target.total));
  }

  function downloadBlob(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportSalesCsv() {
    const esc = (v) => '"' + String(v || "").replace(/"/g, '""') + '"';
    const rows = [
      ["Fecha", "Mesa/Origen", "Método Pago", "Total COP", "Detalle"].map(esc).join(",")
    ];
    appData.sales.forEach((s) => {
      rows.push(
        [s.createdAt, s.tableName, s.method, s.total, s.items].map(esc).join(",")
      );
    });
    appData.fiados
      .filter((f) => !f.paid)
      .forEach((f) => {
        rows.push(
          [f.createdAt, "FIADO PENDIENTE: " + f.customer, "Fiado", f.total, f.items]
            .map(esc)
            .join(",")
        );
      });
    const dateStr = new Date().toISOString().slice(0, 10);
    // UTF-8 BOM for clean Spanish accents in Excel
    downloadBlob(
      "caja-" + dateStr + ".csv",
      "\uFEFF" + rows.join("\r\n"),
      "text/csv;charset=utf-8"
    );
    showToast("Archivo CSV para Excel descargado");
  }

  // ---- QR POSTER MODAL ----
  function openQrModal() {
    const shareUrl = buildShareableUrl();
    byId("qrBizName").textContent = appData.config.name;
    byId("qrFooterHint").textContent =
      appData.config.city + " · Efectivo, Nequi y Daviplata";
    byId("shareableUrlInput").value = shareUrl;

    const mount = byId("qrSvgMount");
    clearEl(mount);
    if (global.MesaListaQR && typeof global.MesaListaQR.renderSvgElement === "function") {
      mount.appendChild(global.MesaListaQR.renderSvgElement(document, shareUrl, 220));
    }
    byId("qrModal").classList.remove("is-hidden");
  }

  // ---- CONFIG MODAL ----
  function renderManageDishesList() {
    const wrap = byId("manageDishesList");
    clearEl(wrap);
    appData.menu.forEach((dish) => {
      wrap.appendChild(
        el("div", { className: "manage-dish-row" }, [
          el("span", {
            textContent:
              dish.name +
              " (" +
              formatCOP(dish.price) +
              ")" +
              (dish.available === false ? " [Agotado]" : "")
          }),
          el("div", { className: "manage-dish-actions" }, [
            el("button", {
              type: "button",
              className: "btn btn-outline btn-xs",
              textContent: dish.available === false ? "Activar" : "Agotar",
              onClick: () => {
                dish.available = dish.available === false;
                persist();
                renderAll();
                renderManageDishesList();
              }
            }),
            el("button", {
              type: "button",
              className: "btn btn-danger-soft btn-xs",
              textContent: "Quitar",
              onClick: () => {
                appData.menu = appData.menu.filter((d) => d.id !== dish.id);
                delete ui.cart[dish.id];
                persist();
                renderAll();
                renderManageDishesList();
              }
            })
          ])
        ])
      );
    });
  }

  function openConfigModal() {
    byId("cfgBizName").value = appData.config.name;
    byId("cfgBizCity").value = appData.config.city;
    byId("cfgBizTagline").value = appData.config.tagline;
    byId("cfgBizWa").value = appData.config.whatsapp;
    byId("cfgBizNequi").value = appData.config.nequi;
    byId("cfgDeliveryFee").value = String(appData.config.deliveryFee);
    byId("cfgTableCount").value = String(appData.config.tableCount);
    renderManageDishesList();
    byId("configModal").classList.remove("is-hidden");
  }

  function saveConfigFromModal() {
    appData.config.name =
      (byId("cfgBizName").value || "").trim().slice(0, 60) || DEFAULT_CONFIG.name;
    appData.config.city =
      (byId("cfgBizCity").value || "").trim().slice(0, 50) || DEFAULT_CONFIG.city;
    appData.config.tagline =
      (byId("cfgBizTagline").value || "").trim().slice(0, 90) || DEFAULT_CONFIG.tagline;
    appData.config.whatsapp = (byId("cfgBizWa").value || "").replace(/\D/g, "") || DEFAULT_CONFIG.whatsapp;
    appData.config.nequi = (byId("cfgBizNequi").value || "").trim().slice(0, 30);
    appData.config.deliveryFee = Math.max(
      0,
      Math.round(Number(byId("cfgDeliveryFee").value) || 0)
    );
    const nextTables = Math.max(
      2,
      Math.min(20, Math.round(Number(byId("cfgTableCount").value) || 8))
    );
    if (nextTables !== appData.config.tableCount) {
      appData.config.tableCount = nextTables;
      const fresh = createEmptyTables(nextTables);
      Object.keys(fresh).forEach((tid) => {
        if (appData.tables[tid]) fresh[tid] = appData.tables[tid];
      });
      appData.tables = fresh;
    }

    persist();
    byId("configModal").classList.add("is-hidden");
    renderAll();
    showToast("Negocio personalizado y guardado");
  }

  function renderAll() {
    renderHeader();
    renderTabs();
    renderMenuView();
    renderTablesView();
    renderCashView();
    updateOnlineBadge();
  }

  function bindEvents() {
    // Tabs
    ["tabMenuBtn", "tabTablesBtn", "tabCashBtn"].forEach((id) => {
      byId(id).addEventListener("click", (e) => {
        ui.activeTab = e.currentTarget.dataset.tab || "menu";
        renderTabs();
      });
    });

    // Menu search
    byId("menuSearchInput").addEventListener("input", (e) => {
      ui.menuSearch = e.target.value || "";
      renderMenuView();
    });

    // Cart Modal
    byId("openCartDrawerBtn").addEventListener("click", () => {
      renderCartModal();
      byId("cartModal").classList.remove("is-hidden");
    });
    byId("closeCartModalBtn").addEventListener("click", () => {
      byId("cartModal").classList.add("is-hidden");
    });

    byId("deliveryModeRow")
      .querySelectorAll(".seg-btn")
      .forEach((btn) => {
        btn.addEventListener("click", () => {
          ui.deliveryMode = btn.dataset.mode || "domicilio";
          renderCartModal();
        });
      });

    byId("custPayRow")
      .querySelectorAll(".seg-btn")
      .forEach((btn) => {
        btn.addEventListener("click", () => {
          ui.custPayMethod = btn.dataset.pay || "Efectivo";
          renderCartModal();
        });
      });

    byId("copyOrderTextBtn").addEventListener("click", () => {
      if (computeItemsTotal(ui.cart).count === 0) return;
      copyToClipboard(buildWhatsAppOrderText(), "Pedido copiado al portapapeles");
    });

    byId("sendWhatsappOrderBtn").addEventListener("click", () => {
      if (computeItemsTotal(ui.cart).count === 0) {
        showToast("Agrega platos antes de pedir.");
        return;
      }
      const text = buildWhatsAppOrderText();
      const waUrl = buildWhatsAppUrl(appData.config.whatsapp, text);
      global.open(waUrl, "_blank", "noopener,noreferrer");
      showToast("Abriendo WhatsApp con tu pedido listo");
    });

    // QR Modal
    byId("openQrModalBtn").addEventListener("click", openQrModal);
    byId("closeQrModalBtn").addEventListener("click", () => {
      byId("qrModal").classList.add("is-hidden");
    });
    byId("copyShareUrlBtn").addEventListener("click", () => {
      copyToClipboard(byId("shareableUrlInput").value, "Enlace personalizado copiado");
    });
    byId("printQrPosterBtn").addEventListener("click", () => {
      global.print();
    });

    // Config Modal
    byId("openConfigBtn").addEventListener("click", openConfigModal);
    byId("closeConfigModalBtn").addEventListener("click", () => {
      byId("configModal").classList.add("is-hidden");
    });
    byId("saveConfigBtn").addEventListener("click", saveConfigFromModal);

    byId("addDishBtn").addEventListener("click", () => {
      const name = (byId("newDishName").value || "").trim();
      const cat = byId("newDishCat").value || "Almuerzos";
      const price = Math.round(Number(byId("newDishPrice").value) || 0);
      if (!name || price <= 0) {
        showToast("Ingresa nombre y precio válido en COP");
        return;
      }
      appData.menu.unshift({
        id: "d_" + Date.now(),
        name: name.slice(0, 60),
        category: cat,
        price: price,
        desc: "Especialidad de la casa.",
        available: true
      });
      byId("newDishName").value = "";
      byId("newDishPrice").value = "";
      persist();
      renderAll();
      renderManageDishesList();
      showToast("Plato agregado al menú");
    });

    byId("resetDemoBtn").addEventListener("click", () => {
      const fresh = defaultState();
      appData.config = fresh.config;
      appData.menu = fresh.menu;
      appData.tables = fresh.tables;
      appData.sales = [];
      appData.fiados = [];
      ui.cart = {};
      ui.selectedTableId = null;
      persist();
      byId("configModal").classList.add("is-hidden");
      renderAll();
      showToast("Demo restaurada a valores originales");
    });

    // Tables POS Events
    byId("closeTableEditorBtn").addEventListener("click", () => {
      ui.selectedTableId = null;
      renderTablesView();
    });
    byId("posDishSearch").addEventListener("input", (e) => {
      ui.posDishSearch = e.target.value || "";
      renderTableEditor();
    });
    byId("tableKitchenNote").addEventListener("input", (e) => {
      if (!ui.selectedTableId || !appData.tables[ui.selectedTableId]) return;
      appData.tables[ui.selectedTableId].note = e.target.value || "";
      persist();
    });

    byId("markKitchenBtn").addEventListener("click", () => {
      const tb = ui.selectedTableId ? appData.tables[ui.selectedTableId] : null;
      if (!tb || computeItemsTotal(tb.items).count === 0) return;
      tb.status = "kitchen";
      if (!tb.openedAt) tb.openedAt = Date.now();
      persist();
      renderTablesView();
      showToast(tb.name + " enviada a cocina");
    });

    byId("markServedBtn").addEventListener("click", () => {
      const tb = ui.selectedTableId ? appData.tables[ui.selectedTableId] : null;
      if (!tb || computeItemsTotal(tb.items).count === 0) return;
      tb.status = "served";
      persist();
      renderTablesView();
      showToast(tb.name + " marcada como servida");
    });

    byId("sendTableWaBtn").addEventListener("click", () => {
      const tb = ui.selectedTableId ? appData.tables[ui.selectedTableId] : null;
      if (!tb) return;
      const { total, count } = computeItemsTotal(tb.items);
      if (count === 0) return;
      const lines = [
        "*Cuenta " + tb.name + " — " + appData.config.name + "*",
        ""
      ];
      Object.keys(tb.items).forEach((id) => {
        const d = findDish(id);
        if (d && tb.items[id] > 0) {
          lines.push("• " + tb.items[id] + "x " + d.name + ": " + formatCOP(d.price * tb.items[id]));
        }
      });
      lines.push("");
      lines.push("*TOTAL: " + formatCOP(total) + "*");
      if (appData.config.nequi) {
        lines.push("Nequi / Daviplata: " + appData.config.nequi);
      }
      global.open("https://wa.me/?text=" + encodeURIComponent(lines.join("\n")), "_blank", "noopener,noreferrer");
    });

    document.querySelectorAll("[data-split]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.splitBy = Number(btn.dataset.split) || 0;
        renderTableEditor();
      });
    });

    byId("tablePayMethods")
      .querySelectorAll(".pay-chip")
      .forEach((btn) => {
        btn.addEventListener("click", () => {
          ui.tablePayMethod = btn.dataset.pay || "Efectivo";
          renderTableEditor();
        });
      });

    byId("tableCashReceived").addEventListener("input", updateTableChangeDisplay);
    byId("confirmTablePayBtn").addEventListener("click", recordTablePayment);

    byId("clearTableBtn").addEventListener("click", () => {
      const tb = ui.selectedTableId ? appData.tables[ui.selectedTableId] : null;
      if (!tb) return;
      tb.items = {};
      tb.note = "";
      tb.status = "free";
      tb.openedAt = null;
      persist();
      renderAll();
      showToast(tb.name + " liberada");
    });

    // Cash & Backup events
    byId("exportCsvBtn").addEventListener("click", exportSalesCsv);
    byId("exportBackupBtn").addEventListener("click", () => {
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadBlob(
        "mesalista-respaldo-" + dateStr + ".json",
        JSON.stringify(appData, null, 2),
        "application/json;charset=utf-8"
      );
      showToast("Respaldo JSON descargado");
    });
    byId("importBackupBtn").addEventListener("click", () => {
      byId("importBackupInput").click();
    });
    byId("importBackupInput").addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (!parsed || !parsed.config || !Array.isArray(parsed.menu)) {
          throw new Error("Formato inválido");
        }
        appData.config = Object.assign({}, DEFAULT_CONFIG, parsed.config);
        appData.menu = parsed.menu;
        appData.tables = parsed.tables || createEmptyTables(appData.config.tableCount);
        appData.sales = Array.isArray(parsed.sales) ? parsed.sales : [];
        appData.fiados = Array.isArray(parsed.fiados) ? parsed.fiados : [];
        persist();
        renderAll();
        showToast("Respaldo restaurado correctamente");
      } catch (_err) {
        showToast("Archivo de respaldo inválido");
      }
    });

    byId("resetSalesBtn").addEventListener("click", () => {
      appData.sales = [];
      persist();
      renderAll();
      showToast("Historial de ventas del turno reiniciado");
    });

    global.addEventListener("online", updateOnlineBadge);
    global.addEventListener("offline", updateOnlineBadge);
  }

  function registerOfflineSw() {
    if (
      global.navigator &&
      "serviceWorker" in global.navigator &&
      global.location &&
      (global.location.protocol === "https:" ||
        global.location.hostname === "localhost" ||
        global.location.hostname === "127.0.0.1")
    ) {
      global.navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  // Expose read-only helper for automated verification
  global.MesaListaApp = {
    buildWhatsAppOrderText,
    buildShareableUrl,
    formatCOP,
    getState: () => appData
  };

  document.addEventListener("DOMContentLoaded", () => {
    applyUrlOverrides();
    bindEvents();
    renderAll();
    registerOfflineSw();
  });
})(globalThis);
