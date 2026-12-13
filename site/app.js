(function () {
  "use strict";

  var i18n = {
    pt: {
      page_title: "Basalt — Canvas infinito offline para Windows",
      skip: "Pular para o conteúdo",
      nav_showcase: "Interface",
      nav_format: "Formato .cnv",
      nav_shortcuts: "Ferramentas",
      nav_download: "Download",
      nav_cta: "Baixar .exe",
      theme_aria: "Alternar tema claro ou escuro",
      hero_badge: "v0.1.0 · Open Source MIT · Windows x64",
      hero_title: "Seu quadro infinito para pensar, desenhar e organizar sem depender da nuvem.",
      hero_subtitle: "Notas adesivas, formas com texto, conectores, desenho à mão livre, frames e múltiplos quadros Kanban juntos em arquivos .cnv simples que pertencem a você.",
      hero_dl: "Baixar para Windows (.exe)",
      hero_gh: "Código no GitHub",
      hero_meta: "Zero conta · Zero telemetria · Associação nativa de arquivos .cnv",
      card_note_tag: "Nota · N",
      card_note_body: "Ideias rápidas ficam salvas no disco em milissegundos, sem login.",
      card_shape_sub: "JSON UTF-8 + SHA-256",
      card_kb_1: "Múltiplos Kanbans na cena",
      card_kb_2: "Tema Claro & Noturno",
      card_scribble: "arraste os cartões pelo canvas!",
      hero_hint: "Dica: clique e arraste os objetos ao redor da logo",
      show_eyebrow: "Interface real · 60 FPS WebGL",
      show_title: "Tudo no mesmo plano espacial, de dia ou à noite.",
      show_desc: "Alterne entre o pergaminho quente para sessões diurnas e o basalto escuro de baixo brilho para trabalhar à noite, mantendo contraste legível em todas as notas e formas.",
      show_saved: "Salvo",
      show_tab_light: "Modo Claro",
      show_tab_dark: "Modo Escuro",
      fmt_eyebrow: "Local-First & Formato Aberto",
      fmt_title: "Seus arquivos não ficam presos em servidores de terceiros.",
      fmt_desc: "Cada arquivo .cnv é um documento JSON UTF-8 validado, fácil de inspecionar, fazer backup, sincronizar na sua pasta preferida ou versionar no Git.",
      p1_title: "Um arquivo = um canvas",
      p1_desc: "Dê duplo clique em qualquer .cnv no Windows Explorer ou arraste-o para a janela. Abra vários projetos lado a lado.",
      p2_title: "Kanban como objeto da cena",
      p2_desc: "Posicione quantos quadros Kanban independentes quiser ao lado de diagramas, imagens de referência e anotações.",
      p3_title: "Traço fluido & pressão",
      p3_desc: "Caneta livre com suporte a pressão de mesa digitalizadora, tipografia manuscrita e setas ancoradas que acompanham movimentos.",
      p4_title: "Gravação atômica SHA-256",
      p4_desc: "Autosave nativo com verificação de integridade e cópia de recuperação automática contra conflitos externos.",
      copy_btn: "Copiar JSON",
      copied_btn: "Copiado!",
      tools_eyebrow: "Fluxo de Teclado",
      tools_title: "Trilho compacto e atalhos de uma tecla.",
      tools_desc: "Clique nos carimbos do trilho abaixo para explorar cada ferramenta do editor.",
      sc_pan: "Segurar e arrastar o canvas",
      sc_space: "Espaço",
      sc_copy: "Copiar / Colar objetos ou imagens",
      sc_dup: "Duplicar seleção",
      sc_undo: "Desfazer / Refazer",
      sc_all: "Selecionar toda a cena",
      sc_reset: "Resetar zoom para 100%",
      sc_fit: "Enquadrar toda a cena",
      sc_save: "Salvar documento .cnv",
      dl_sec_eyebrow: "Download Direto · Windows 10 & 11 (x64)",
      dl_sec_title: "Baixe o Basalt com um clique, direto para o seu PC.",
      dl_sec_desc: "Gratuito, 100% offline e sem cadastro. Clique para iniciar o download na hora — sem etapas intermediárias.",
      dl_inst_badge: "Recomendado",
      dl_inst_title: "Instalador para Windows",
      dl_inst_desc: "Instala no sistema, cria atalho no Menu Iniciar e associa automaticamente a extensão .cnv para abrir seus quadros com duplo clique.",
      dl_perk_1: "Abre arquivos .cnv com duplo clique no Explorer",
      dl_perk_2: "Atalho pronto no Menu Iniciar + ícone oficial",
      dl_perk_3: "Atualização limpa e desinstalador incluso",
      dl_inst_btn: "Baixar Instalador (.exe)",
      dl_port_badge: "Sem instalação",
      dl_port_title: "Versão Portátil",
      dl_port_desc: "Prefere não instalar? Extraia o arquivo .zip em qualquer pasta ou pendrive e abra o Basalt.exe direto, sem precisar de permissão de administrador.",
      dl_port_btn: "Baixar Portátil (.zip)",
      dl_smartscreen: "<strong>Nota sobre o Windows SmartScreen:</strong> como o Basalt é um projeto independente sem certificado comercial pago, o Windows pode exibir um aviso na primeira abertura (clique em <em>Mais informações</em> → <em>Executar assim mesmo</em>).",
      dl_sha_link: "Verificar SHA-256",
      donate_title: "Gostou do Basalt? Apoie o projeto",
      donate_desc: "Gratuito, sem anúncios e feito de forma independente. Escolha sua região para contribuir:",
      donate_br: "Brasil",
      donate_world: "Mundo",
      oss_eyebrow: "100% Código Aberto · MIT",
      oss_title: "Compile ou contribua pelo código-fonte",
      oss_desc: "Construído com Electron, React, TypeScript, PixiJS e RBush, com suíte de testes unitários (Vitest) e E2E (Playwright).",
      oss_repo: "Repositório GitHub",
      oss_spec: "Especificação .cnv",
      oss_contrib: "Guia de Contribuição",
      footer_copy: "Basalt · Software livre sob licença MIT · Feito para durar offline."
    },
    en: {
      page_title: "Basalt — Offline infinite canvas for Windows",
      skip: "Skip to content",
      nav_showcase: "Interface",
      nav_format: ".cnv Format",
      nav_shortcuts: "Tools",
      nav_download: "Download",
      nav_cta: "Download .exe",
      theme_aria: "Toggle light or dark theme",
      hero_badge: "v0.1.0 · MIT Open Source · Windows x64",
      hero_title: "Your spatial workspace to think, sketch, and organize without cloud lock-in.",
      hero_subtitle: "Sticky notes, shapes with inline text, anchored connectors, freehand ink, frames, and multiple Kanban boards inside plain .cnv files you actually own.",
      hero_dl: "Download for Windows (.exe)",
      hero_gh: "Source on GitHub",
      hero_meta: "No account · Zero telemetry · Native .cnv file association",
      card_note_tag: "Note · N",
      card_note_body: "Quick ideas save directly to disk in milliseconds, no login required.",
      card_shape_sub: "UTF-8 JSON + SHA-256",
      card_kb_1: "Multiple Kanbans on canvas",
      card_kb_2: "Light & Night themes",
      card_scribble: "drag these cards around!",
      hero_hint: "Tip: click and drag the objects around the logo",
      show_eyebrow: "Real Interface · 60 FPS WebGL",
      show_title: "Everything on one spatial plane, day or night.",
      show_desc: "Switch between warm parchment for daylight work and low-glare dark basalt for night sessions, with semantic surface colors that stay legible in both.",
      show_saved: "Saved",
      show_tab_light: "Light Mode",
      show_tab_dark: "Dark Mode",
      fmt_eyebrow: "Local-First & Open Format",
      fmt_title: "Your boards never get trapped on someone else's servers.",
      fmt_desc: "Every .cnv file is a validated UTF-8 JSON document — easy to inspect, back up, sync with your own folder, or track with Git.",
      p1_title: "One file = one canvas",
      p1_desc: "Double-click any .cnv file in Windows Explorer or drop it onto a window. Keep multiple boards open side by side.",
      p2_title: "Kanban as a scene object",
      p2_desc: "Place as many independent Kanban boards as you need right next to architecture diagrams, reference images, and notes.",
      p3_title: "Fluid ink & pen pressure",
      p3_desc: "Freehand pen with stylus pressure support, handwritten typography, and anchored arrows that follow connected objects.",
      p4_title: "Atomic SHA-256 saves",
      p4_desc: "Native autosave with SHA-256 integrity checks and automatic recovery copies if an external conflict happens.",
      copy_btn: "Copy JSON",
      copied_btn: "Copied!",
      tools_eyebrow: "Keyboard-First Flow",
      tools_title: "Compact rail and single-key shortcuts.",
      tools_desc: "Click any stamp on the rail below to inspect Basalt's editing tools.",
      sc_pan: "Hold and drag to pan canvas",
      sc_space: "Space",
      sc_copy: "Copy / Paste objects or images",
      sc_dup: "Duplicate selection",
      sc_undo: "Undo / Redo",
      sc_all: "Select entire scene",
      sc_reset: "Reset zoom to 100%",
      sc_fit: "Fit entire scene in view",
      sc_save: "Save .cnv document",
      dl_sec_eyebrow: "Direct Download · Windows 10 & 11 (x64)",
      dl_sec_title: "Download Basalt in one click, straight to your PC.",
      dl_sec_desc: "Free, 100% offline, and zero sign-up. Click once to start downloading immediately — no intermediate pages.",
      dl_inst_badge: "Recommended",
      dl_inst_title: "Windows Installer",
      dl_inst_desc: "Installs cleanly on your system, creates a Start Menu shortcut, and registers .cnv files so boards open on double-click.",
      dl_perk_1: "Double-click any .cnv file in Explorer to open",
      dl_perk_2: "Start Menu shortcut + official desktop icon",
      dl_perk_3: "Clean upgrades and uninstaller included",
      dl_inst_btn: "Download Installer (.exe)",
      dl_port_badge: "No installation",
      dl_port_title: "Portable Version",
      dl_port_desc: "Prefer not to install? Unzip anywhere or onto a USB drive and launch Basalt.exe directly — no administrator permissions required.",
      dl_port_btn: "Download Portable (.zip)",
      dl_smartscreen: "<strong>Windows SmartScreen note:</strong> because Basalt is an independent project without a paid commercial EV certificate, Windows may show a prompt on first launch (click <em>More info</em> → <em>Run anyway</em>).",
      dl_sha_link: "Verify SHA-256",
      donate_title: "Enjoying Basalt? Support the project",
      donate_desc: "Free, ad-free, and independently crafted. Pick your region to leave a tip:",
      donate_br: "Brazil",
      donate_world: "World",
      oss_eyebrow: "100% Open Source · MIT",
      oss_title: "Build from source or contribute",
      oss_desc: "Built with Electron, React, TypeScript, PixiJS, and RBush, backed by Vitest unit tests and Playwright Electron E2E suites.",
      oss_repo: "GitHub Repository",
      oss_spec: ".cnv Specification",
      oss_contrib: "Contributing Guide",
      footer_copy: "Basalt · Free software under the MIT License · Built to last offline."
    }
  };

  var toolCatalog = {
    select: {
      key: "V",
      pt: ["Selecionar e mover", "Arraste caixas de seleção múltipla, redimensione objetos, reordene camadas e edite cores semânticas no inspetor contextual."],
      en: ["Select & Move", "Drag marquee selection boxes, resize items, reorder layers, and adjust semantic surface colors in the contextual inspector."]
    },
    text: {
      key: "T",
      pt: ["Texto livre", "Clique em qualquer ponto (ou dê duplo clique no vazio) para escrever com fonte Manuscrita, Sans ou Monoespaçada."],
      en: ["Freeform Text", "Click anywhere (or double-click empty space) to type using Handwritten, Sans, or Monospace typography."]
    },
    note: {
      key: "N",
      pt: ["Nota adesiva", "Clique ou arraste para criar notas com sombra de papel e 6 cores semânticas adaptadas aos temas claro e escuro."],
      en: ["Sticky Note", "Click or drag to place notes with subtle paper elevation and 6 semantic colors tuned for both light and dark modes."]
    },
    rectangle: {
      key: "R",
      pt: ["Retângulo com texto", "Desenhe blocos para diagramas e fluxos; dê duplo clique para editar texto centralizado inline."],
      en: ["Rectangle with Text", "Draw blocks for diagrams and flows; double-click any shape to edit centered multiline text inline."]
    },
    ellipse: {
      key: "O",
      pt: ["Elipse com texto", "Crie nós de decisão, estados e destaques orgânicos com ancoragem para setas nos quatro lados."],
      en: ["Ellipse with Text", "Create decision nodes, states, and callouts with 4-side anchor points for connectors."]
    },
    connector: {
      key: "A",
      pt: ["Seta / Conector", "Conecte notas, formas e textos; as setas recalculam a rota automaticamente quando você move os itens."],
      en: ["Anchored Connector", "Link notes, shapes, and text blocks; arrows re-route automatically whenever endpoints move."]
    },
    pen: {
      key: "P",
      pt: ["Caneta livre", "Rabisque anotações, sublinhados e esboços com espessura ajustável e sensibilidade à pressão."],
      en: ["Freehand Pen", "Sketch annotations, underlines, and rough diagrams with adjustable stroke width and stylus pressure."]
    },
    kanban: {
      key: "K",
      pt: ["Quadro Kanban", "Adicione múltiplos quadros Kanban independentes na cena, com colunas customizáveis e arrasto fluido de cartões."],
      en: ["Kanban Board", "Drop multiple independent Kanban boards onto your canvas with custom columns and smooth card drag-and-drop."]
    },
    frame: {
      key: "F",
      pt: ["Frame agrupador", "Agrupe conjuntos de notas, formas e traços em áreas nomeadas que se movem juntas em uma única operação."],
      en: ["Grouping Frame", "Organize related notes, shapes, and strokes into titled regions that move together atomically."]
    },
    image: {
      key: "I",
      pt: ["Imagem local", "Importe arquivos PNG, JPEG ou WebP (ou cole direto com Ctrl+V) embutidos no próprio arquivo .cnv com hash SHA-256."],
      en: ["Local Image", "Import PNG, JPEG, or WebP files (or paste via Ctrl+V) embedded directly inside the .cnv file with SHA-256 verification."]
    },
    hand: {
      key: "H",
      pt: ["Mão (Pan)", "Navegue livremente pelo canvas infinito — ou apenas segure Espaço / botão do meio do mouse a qualquer momento."],
      en: ["Hand Pan", "Glide across the infinite canvas — or simply hold Space / middle mouse button while using any other tool."]
    }
  };

  var cnvSnippets = {
    notes: JSON.stringify({
      format: "cnv",
      version: 2,
      order: ["note_1", "shape_1", "conn_1"],
      entities: {
        note_1: {
          id: "note_1",
          kind: "note",
          color: "amber",
          box: { x: -180, y: -60, width: 200, height: 130 },
          text: "Local-first architecture"
        },
        shape_1: {
          id: "shape_1",
          kind: "shape",
          shape: "rectangle",
          color: "teal",
          box: { x: 110, y: -40, width: 190, height: 90 },
          text: "Plain UTF-8 .cnv"
        },
        conn_1: {
          id: "conn_1",
          kind: "connector",
          start: { itemId: "note_1", side: "east" },
          end: { itemId: "shape_1", side: "west" }
        }
      }
    }, null, 2),
    kanban: JSON.stringify({
      id: "kanban_sprint",
      kind: "kanban",
      title: "Basalt v0.1",
      box: { x: 0, y: -220, width: 680, height: 430 },
      content: {
        columnIds: ["todo", "doing", "done"],
        columns: {
          todo: { id: "todo", title: "To Do", cardIds: ["c2"] },
          doing: { id: "doing", title: "In Progress", cardIds: [] },
          done: { id: "done", title: "Done", cardIds: ["c1"] }
        },
        cards: {
          c1: { id: "c1", title: "Dark theme", description: "Warm low-glare basalt palette." },
          c2: { id: "c2", title: "Frame export", description: "Crop frames to PNG/SVG." }
        }
      }
    }, null, 2),
    stroke: JSON.stringify({
      frame_1: {
        id: "frame_1",
        kind: "frame",
        title: "Sketch Area",
        box: { x: -320, y: -180, width: 460, height: 300 }
      },
      stroke_1: {
        id: "stroke_1",
        kind: "stroke",
        parentId: "frame_1",
        box: { x: -290, y: -110, width: 180, height: 24 },
        color: "#c85a48",
        width: 5,
        points: [
          { x: 4, y: 14, pressure: 0.45 },
          { x: 92, y: 6, pressure: 0.8 },
          { x: 176, y: 12, pressure: 0.5 }
        ]
      }
    }, null, 2)
  };

  var htmlKeys = { dl_smartscreen: true };
  var currentLang = "pt";
  var currentTool = "select";
  var currentCnvTab = "notes";

  function detectInitialLang() {
    try {
      var saved = localStorage.getItem("basalt-site:lang");
      if (saved === "pt" || saved === "en") return saved;
    } catch (_) {}
    var nav = (navigator.language || "").toLowerCase();
    return nav.indexOf("pt") === 0 ? "pt" : "en";
  }

  function selectTool(toolId) {
    if (!toolCatalog[toolId]) return;
    currentTool = toolId;
    document.querySelectorAll("[data-tool]").forEach(function (el) {
      el.setAttribute("aria-selected", el.getAttribute("data-tool") === currentTool ? "true" : "false");
    });
    renderToolCard();
  }

  function renderToolPills() {
    var grid = document.getElementById("tool-pills-grid");
    if (!grid) return;
    grid.innerHTML = "";
    Object.keys(toolCatalog).forEach(function (id) {
      var item = toolCatalog[id];
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tool-pill";
      btn.setAttribute("data-tool", id);
      btn.setAttribute("aria-selected", id === currentTool ? "true" : "false");
      var label = document.createElement("span");
      label.textContent = (item[currentLang] || item.pt)[0];
      var kbd = document.createElement("kbd");
      kbd.textContent = item.key;
      btn.appendChild(label);
      btn.appendChild(kbd);
      btn.addEventListener("click", function () {
        selectTool(id);
      });
      grid.appendChild(btn);
    });
  }

  function renderToolCard() {
    var info = toolCatalog[currentTool];
    if (!info) return;
    var pair = info[currentLang] || info.pt;
    var nameEl = document.getElementById("tool-name");
    var descEl = document.getElementById("tool-desc");
    var keyEl = document.getElementById("tool-key");
    if (nameEl) nameEl.textContent = pair[0];
    if (descEl) descEl.textContent = pair[1];
    if (keyEl) keyEl.textContent = info.key;
  }

  function applyLang(lang) {
    currentLang = lang === "en" ? "en" : "pt";
    var dict = i18n[currentLang];
    document.documentElement.lang = currentLang === "pt" ? "pt-BR" : "en";
    document.title = dict.page_title;

    var nodes = document.querySelectorAll("[data-i18n]");
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute("data-i18n");
      if (dict[key] !== undefined) {
        if (htmlKeys[key]) nodes[i].innerHTML = dict[key];
        else nodes[i].textContent = dict[key];
      }
    }

    var ariaNodes = document.querySelectorAll("[data-i18n-aria]");
    for (var j = 0; j < ariaNodes.length; j++) {
      var aKey = ariaNodes[j].getAttribute("data-i18n-aria");
      if (dict[aKey]) ariaNodes[j].setAttribute("aria-label", dict[aKey]);
    }

    var btns = document.querySelectorAll("[data-lang-btn]");
    for (var k = 0; k < btns.length; k++) {
      var isMatch = btns[k].getAttribute("data-lang-btn") === currentLang;
      btns[k].setAttribute("aria-pressed", isMatch ? "true" : "false");
    }

    var donateBtns = document.querySelectorAll("[data-donate-region]");
    for (var d = 0; d < donateBtns.length; d++) {
      var region = donateBtns[d].getAttribute("data-donate-region");
      var preferred = (currentLang === "pt" && region === "br") || (currentLang === "en" && region === "world");
      donateBtns[d].setAttribute("data-preferred", preferred ? "true" : "false");
    }

    renderToolPills();
    renderToolCard();
    try {
      localStorage.setItem("basalt-site:lang", currentLang);
    } catch (_) {}
  }

  function setShotMode(mode) {
    var isDark = mode === "dark";
    var lightImg = document.getElementById("img-shot-light");
    var darkImg = document.getElementById("img-shot-dark");
    var tabLight = document.getElementById("tab-shot-light");
    var tabDark = document.getElementById("tab-shot-dark");
    if (lightImg && darkImg) {
      lightImg.hidden = isDark;
      darkImg.hidden = !isDark;
    }
    if (tabLight && tabDark) {
      tabLight.setAttribute("aria-selected", isDark ? "false" : "true");
      tabDark.setAttribute("aria-selected", isDark ? "true" : "false");
    }
  }

  function syncThemeIcons(mode) {
    var moon = document.getElementById("icon-moon");
    var sun = document.getElementById("icon-sun");
    if (!moon || !sun) return;
    if (mode === "dark") {
      moon.setAttribute("hidden", "");
      sun.removeAttribute("hidden");
    } else {
      sun.setAttribute("hidden", "");
      moon.removeAttribute("hidden");
    }
  }

  function applyTheme(mode) {
    var next = mode === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    syncThemeIcons(next);
    setShotMode(next);
    try {
      localStorage.setItem("basalt:theme", next);
    } catch (_) {}
  }

  // Wire Hero connector arrow between #drag-note and #drag-shape
  function updateHeroWire() {
    var stage = document.getElementById("hero-stage");
    var note = document.getElementById("drag-note");
    var shape = document.getElementById("drag-shape");
    var path = document.getElementById("wire-note-shape");
    if (!stage || !note || !shape || !path) return;
    if (window.innerWidth <= 980) {
      path.setAttribute("d", "");
      return;
    }

    var sRect = stage.getBoundingClientRect();
    var nRect = note.getBoundingClientRect();
    var tRect = shape.getBoundingClientRect();

    var x1 = nRect.left - sRect.left + nRect.width * 0.5;
    var y1 = nRect.bottom - sRect.top + 2;
    var x2 = tRect.left - sRect.left + tRect.width * 0.5;
    var y2 = tRect.top - sRect.top - 6;

    var dy = Math.max(36, Math.abs(y2 - y1) * 0.5);
    var d = "M " + x1.toFixed(1) + " " + y1.toFixed(1) +
            " C " + x1.toFixed(1) + " " + (y1 + dy).toFixed(1) + ", " +
            x2.toFixed(1) + " " + (y2 - dy).toFixed(1) + ", " +
            x2.toFixed(1) + " " + y2.toFixed(1);
    path.setAttribute("d", d);
  }

  function initHeroDraggable() {
    var stage = document.getElementById("hero-stage");
    var cards = document.querySelectorAll("[data-draggable]");
    if (!stage) return;

    cards.forEach(function (card) {
      var offset = { x: 0, y: 0 };
      var startPointer = null;

      card.addEventListener("pointerdown", function (e) {
        if (window.innerWidth <= 980 || e.button !== 0) return;
        startPointer = { x: e.clientX - offset.x, y: e.clientY - offset.y };
        card.classList.add("is-dragging");
        card.setPointerCapture(e.pointerId);
      });

      card.addEventListener("pointermove", function (e) {
        if (!startPointer) return;
        offset.x = e.clientX - startPointer.x;
        offset.y = e.clientY - startPointer.y;
        card.style.translate = offset.x + "px " + offset.y + "px";
        updateHeroWire();
      });

      function endDrag(e) {
        if (!startPointer) return;
        startPointer = null;
        card.classList.remove("is-dragging");
        if (e && card.hasPointerCapture && card.hasPointerCapture(e.pointerId)) {
          card.releasePointerCapture(e.pointerId);
        }
      }

      card.addEventListener("pointerup", endDrag);
      card.addEventListener("pointercancel", endDrag);
    });

    window.addEventListener("resize", updateHeroWire);
    requestAnimationFrame(updateHeroWire);
  }

  // Event bindings
  document.querySelectorAll("[data-lang-btn]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      applyLang(btn.getAttribute("data-lang-btn"));
    });
  });

  var themeBtn = document.getElementById("theme-toggle");
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      var cur = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
      applyTheme(cur === "dark" ? "light" : "dark");
    });
  }

  document.querySelectorAll("[data-shot]").forEach(function (tab) {
    tab.addEventListener("click", function () {
      setShotMode(tab.getAttribute("data-shot"));
    });
  });

  document.querySelectorAll(".rail-tool[data-tool]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      selectTool(btn.getAttribute("data-tool"));
    });
  });

  function renderCnvSnippet(tabName) {
    currentCnvTab = tabName;
    var codeEl = document.getElementById("cnv-code");
    if (codeEl && cnvSnippets[tabName]) {
      codeEl.textContent = cnvSnippets[tabName];
    }
    document.querySelectorAll("[data-cnv-tab]").forEach(function (btn) {
      btn.setAttribute("aria-selected", btn.getAttribute("data-cnv-tab") === tabName ? "true" : "false");
    });
  }

  document.querySelectorAll("[data-cnv-tab]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      renderCnvSnippet(btn.getAttribute("data-cnv-tab"));
    });
  });

  var copyBtn = document.getElementById("copy-cnv");
  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      var text = cnvSnippets[currentCnvTab] || "";
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          copyBtn.textContent = i18n[currentLang].copied_btn;
          setTimeout(function () {
            copyBtn.textContent = i18n[currentLang].copy_btn;
          }, 1400);
        });
      }
    });
  }

  // Smooth-scroll top/hero 1-click download buttons down to #download (without blocking the instant download)
  document.querySelectorAll("[data-scroll-download]").forEach(function (link) {
    link.addEventListener("click", function () {
      var dlSection = document.getElementById("download");
      if (dlSection && dlSection.scrollIntoView) {
        var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        dlSection.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      }
    });
  });

  // Quietly keep direct binary links & file sizes synced if a newer GitHub Release is published
  function syncLatestReleaseAssets() {
    if (!window.fetch) return;
    fetch("https://api.github.com/repos/renanerss/basalt/releases?per_page=1")
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (list) {
        if (!Array.isArray(list) || !list.length) return;
        var rel = list[0];
        if (!rel || !Array.isArray(rel.assets)) return;
        var tag = rel.tag_name || "v0.1.0";
        var exeAsset = null;
        var zipAsset = null;
        var shaAsset = null;

        for (var i = 0; i < rel.assets.length; i++) {
          var a = rel.assets[i];
          if (!a || !a.name || !a.browser_download_url) continue;
          if (/\.exe$/i.test(a.name)) exeAsset = a;
          else if (/\.zip$/i.test(a.name)) zipAsset = a;
          else if (/SHA256SUMS/i.test(a.name)) shaAsset = a;
        }

        if (exeAsset) {
          document.querySelectorAll("[data-dl-installer]").forEach(function (el) {
            el.setAttribute("href", exeAsset.browser_download_url);
          });
          var instMeta = document.querySelector("[data-dl-inst-meta]");
          if (instMeta && exeAsset.size) {
            instMeta.textContent = tag + " · .exe · " + Math.round(exeAsset.size / (1024 * 1024)) + " MB";
          }
        }
        if (zipAsset) {
          document.querySelectorAll("[data-dl-portable]").forEach(function (el) {
            el.setAttribute("href", zipAsset.browser_download_url);
          });
          var portMeta = document.querySelector("[data-dl-port-meta]");
          if (portMeta && zipAsset.size) {
            portMeta.textContent = tag + " · .zip · " + Math.round(zipAsset.size / (1024 * 1024)) + " MB";
          }
        }
        if (shaAsset) {
          document.querySelectorAll("[data-dl-sha]").forEach(function (el) {
            el.setAttribute("href", shaAsset.browser_download_url);
          });
        }
      })
      .catch(function () {});
  }

  // Boot
  var initialTheme = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  syncThemeIcons(initialTheme);
  setShotMode(initialTheme);
  renderCnvSnippet("notes");
  applyLang(detectInitialLang());
  initHeroDraggable();
  syncLatestReleaseAssets();
})();
