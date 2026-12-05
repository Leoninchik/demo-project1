(function () {
  "use strict";

  const SITE_CONTACTS = {
    phoneDisplay: "+7 927 511 57 13",
    phoneLink: "+79275115713",
    phone2Display: "+7 927 257 56 51",
    phone2Link: "+79272575651",
    email: "info@lemsolutions.ru",
    address: "г. Волжский, ул. Энгельса 30",
    telegramUrl: "https://t.me/ВАШ_TELEGRAM",
    whatsappUrl: "https://wa.me/79272575651?text=" + encodeURIComponent("Здравствуйте! Интересует продукция LEM Solutions."),
    maxUrl: "https://max.ru/u/ВАША_ССЫЛКА_MAX",
    vkUrl: "https://vk.ru/id200010217605",
  };

  const TEAM_MEMBERS = [
    { id: "alexey", name: "Алексей", role: "Инженер Ricoh", photo: "alexey.webp" },
    { id: "dmitry", name: "Дмитрий", role: "Инженер Canon", photo: "dmitry.webp" },
    { id: "veronika", name: "Вероника", role: "Менеджер по продажам", photo: "veronika.webp" },
    { id: "valera", name: "Валера", role: "Главный технолог", photo: "valera.webp" },
  ];

  const LEAD_ENDPOINT = "./lead.php";
  const REQUEST_TIMEOUT_MS = 20000;
  const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

  // Яндекс Метрика — замените на ваш реальный номер счётчика
  const METRIKA_ID = 12345678;

  function reachGoal(goal, params) {
    if (typeof ym === "function" && METRIKA_ID) {
      try {
        ym(METRIKA_ID, "reachGoal", goal, params || {});
      } catch (e) {
        console.warn("Metrika reachGoal error", e);
      }
    }
  }

  const ICONS = {
    check: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    chat: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    phone: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
    mail: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>',
    mapPin: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
    paperclip: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>',
    userPhoto: '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  };

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  window.__lemImgFallback = function (img) {
    const list = (img.getAttribute("data-fallbacks") || "").split("|").filter(Boolean);
    if (list.length) {
      const next = list.shift();
      img.setAttribute("data-fallbacks", list.join("|"));
      img.src = next;
    } else {
      img.onerror = null;
      img.style.display = "none";
    }
  };

  function isValidMessenger(u) {
    return typeof u === "string" && u.trim() !== "" && !/ВАШ_|yourusername|example/i.test(u);
  }

  function setMessengerLink(id, url) {
    const el = document.getElementById(id);
    if (!el) return;
    if (typeof url === "string" && url.trim() !== "") {
      el.href = url;
    }
    el.style.display = "";
  }

  function buildTeamSectionHtml() {
    const cardsHtml = TEAM_MEMBERS.map((member) => {
      const photoHtml = member.photo
        ? `<img src="${escapeHtml(member.photo)}" alt="${escapeHtml(member.name)} — ${escapeHtml(member.role)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" /><div class="team-photo-placeholder hidden">${ICONS.userPhoto}<span>${escapeHtml(member.photo)}</span></div>`
        : `<div class="team-photo-placeholder">${ICONS.userPhoto}<span>Место для фото</span></div>`;
      return `
        <article class="team-card">
          <div class="team-photo-box">${photoHtml}</div>
          <div class="team-body">
            <h3 class="team-name">${escapeHtml(member.name)}</h3>
            <p class="team-role">${escapeHtml(member.role)}</p>
          </div>
        </article>`;
    }).join("");
    return `
      <section class="team-section">
        <div class="team-section-header">
          <h2>Наша команда</h2>
          <p>Специалисты, которые помогут подобрать оборудование и материалы</p>
        </div>
        <div class="team-grid">${cardsHtml}</div>
      </section>`;
  }

  function buildLeadFormHtml(source, productName) {
    const productBlock = productName
      ? `<div class="form-product-box">
           <div class="form-product-label">Запрос по направлению / товару</div>
           <div class="form-product-value">${escapeHtml(productName)}</div>
         </div>`
      : "";
    return `
      <form class="lead-form" data-lead-form="${source}" data-product="${escapeHtml(productName || "")}" enctype="multipart/form-data" novalidate>
        <div class="hidden" aria-hidden="true">
          <label for="${source}-website">Website</label>
          <input id="${source}-website" name="website" type="text" tabindex="-1" autocomplete="off" />
        </div>
        ${productBlock}
        <div>
          <label for="${source}-name" class="form-label">Имя *</label>
          <input id="${source}-name" name="name" autocomplete="name" required maxlength="120" class="form-input" placeholder="Как к вам обращаться" />
        </div>
        <div>
          <label for="${source}-phone" class="form-label">Телефон *</label>
          <input id="${source}-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="25" class="form-input" placeholder="+7 (900) 000-00-00" />
          <p id="${source}-phone-error" class="field-error hidden"></p>
        </div>
        <div>
          <label for="${source}-email" class="form-label">Email</label>
          <input id="${source}-email" name="email" type="email" autocomplete="email" maxlength="254" class="form-input" placeholder="name@company.ru" />
        </div>
        <div>
          <label for="${source}-message" class="form-label">Сообщение</label>
          <textarea id="${source}-message" name="message" rows="4" maxlength="3000" class="form-input" placeholder="Укажите интересующую модель оборудования, материалы или задачу"></textarea>
        </div>
        <div class="file-upload-wrap">
          <label for="${source}-file" class="form-label">Вложить файл (необязательно)</label>
          <div class="file-upload-box">
            <label for="${source}-file" class="file-upload-trigger">
              ${ICONS.paperclip}
              <span id="${source}-file-label">Выбрать файл...</span>
            </label>
            <button type="button" id="${source}-file-clear" class="file-clear-btn hidden">Убрать</button>
            <input id="${source}-file" name="attachment" type="file" class="hidden" accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff,.doc,.docx,.xls,.xlsx,.txt,.rtf,.csv,.zip,.rar,.7z,.cdr,.ai,.eps,.psd" />
          </div>
          <p class="file-hint">Фото, документ, макет или архив — до 10 МБ.</p>
          <p id="${source}-file-error" class="field-error hidden"></p>
        </div>
        <label class="consent-label">
          <input type="checkbox" name="consent" required />
          <span>
            Согласен(на) на обработку персональных данных в соответствии с
            <button type="button" class="link-inline" data-legal="privacy">Политикой конфиденциальности</button>. *
          </span>
        </label>
        <button type="submit" class="btn btn-submit">Отправить заявку</button>
        <div class="form-status-box"></div>
        <p class="form-note">* Поля, обязательные для заполнения.</p>
      </form>`;
  }

  function bindLeadForm(formEl, autoFocusName) {
    if (!formEl) return;
    const source = formEl.getAttribute("data-lead-form");
    const productName = formEl.getAttribute("data-product") || "";
    const nameInput = formEl.querySelector('input[name="name"]');
    const phoneInput = formEl.querySelector('input[name="phone"]');
    const phoneErrorEl = formEl.querySelector("#" + source + "-phone-error");
    const fileInput = formEl.querySelector("#" + source + "-file");
    const fileLabelEl = formEl.querySelector("#" + source + "-file-label");
    const fileClearBtn = formEl.querySelector("#" + source + "-file-clear");
    const fileErrorEl = formEl.querySelector("#" + source + "-file-error");
    const submitBtn = formEl.querySelector('button[type="submit"]');
    const statusBox = formEl.querySelector(".form-status-box");

    let submitting = false;

    if (autoFocusName && nameInput) nameInput.focus();

    function setPhoneError(msg) {
      if (!phoneErrorEl || !phoneInput) return;
      if (msg) {
        phoneErrorEl.textContent = msg;
        phoneErrorEl.classList.remove("hidden");
        phoneInput.classList.add("error");
        phoneInput.setAttribute("aria-invalid", "true");
      } else {
        phoneErrorEl.textContent = "";
        phoneErrorEl.classList.add("hidden");
        phoneInput.classList.remove("error");
        phoneInput.removeAttribute("aria-invalid");
      }
    }

    function setFileError(msg) {
      if (!fileErrorEl) return;
      if (msg) {
        fileErrorEl.textContent = msg;
        fileErrorEl.classList.remove("hidden");
      } else {
        fileErrorEl.textContent = "";
        fileErrorEl.classList.add("hidden");
      }
    }

    function resetFileUi() {
      if (fileInput) fileInput.value = "";
      if (fileLabelEl) fileLabelEl.textContent = "Выбрать файл...";
      if (fileClearBtn) fileClearBtn.classList.add("hidden");
      setFileError(null);
    }

    if (phoneInput) phoneInput.addEventListener("input", () => setPhoneError(null));

    if (fileInput) {
      fileInput.addEventListener("change", () => {
        setFileError(null);
        const file = fileInput.files && fileInput.files[0];
        if (!file) { resetFileUi(); return; }
        if (file.size > MAX_FILE_SIZE_BYTES) {
          setFileError("Файл слишком большой. Максимальный размер — 10 МБ.");
          fileInput.value = "";
          if (fileLabelEl) fileLabelEl.textContent = "Выбрать файл...";
          if (fileClearBtn) fileClearBtn.classList.add("hidden");
          return;
        }
        const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
        if (fileLabelEl) fileLabelEl.textContent = `${file.name} (${sizeMb} МБ)`;
        if (fileClearBtn) fileClearBtn.classList.remove("hidden");
      });
    }

    if (fileClearBtn) fileClearBtn.addEventListener("click", resetFileUi);

    formEl.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (submitting) return;
      if (statusBox) statusBox.innerHTML = "";
      if (!formEl.reportValidity()) return;

      const formData = new FormData(formEl);
      if (String(formData.get("website") || "").trim() !== "") {
        if (statusBox) statusBox.innerHTML = `<div role="status" class="form-status-success">${ICONS.check}<span>Заявка принята. Специалист свяжется с вами в рабочее время.</span></div>`;
        reachGoal("form_submit", { source: source || "unknown", product: productName || "" });
        formEl.reset();
        resetFileUi();
        return;
      }

      const phoneRaw = String(formData.get("phone") || "").trim();
      const phoneDigits = phoneRaw.replace(/\D/g, "");
      if (phoneDigits.length < 7 || phoneDigits.length > 15) {
        setPhoneError("Введите корректный номер телефона (от 7 до 15 цифр).");
        if (phoneInput) phoneInput.focus();
        return;
      }
      setPhoneError(null);

      const selectedFile = fileInput && fileInput.files && fileInput.files[0];
      if (selectedFile && selectedFile.size > MAX_FILE_SIZE_BYTES) {
        setFileError("Файл слишком большой. Максимальный размер — 10 МБ.");
        return;
      }

      formData.set("name", String(formData.get("name") || "").trim());
      formData.set("phone", phoneRaw);
      formData.set("email", String(formData.get("email") || "").trim());
      formData.set("message", String(formData.get("message") || "").trim());
      formData.set("product", productName);
      formData.set("source", source);
      formData.set("consent", formData.get("consent") === "on" ? "true" : "false");
      formData.set("pageUrl", window.location.href);

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

      submitting = true;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Отправка...";
      }

      try {
        const response = await fetch(LEAD_ENDPOINT, {
          method: "POST",
          body: formData,
          signal: controller.signal,
        });
        const respData = await response.json().catch(() => null);
        if (!response.ok || (respData && respData.ok === false)) {
          throw new Error((respData && respData.error) || "Request failed: " + response.status);
        }
        if (statusBox) statusBox.innerHTML = `<div role="status" class="form-status-success">${ICONS.check}<span>Заявка принята. Специалист свяжется с вами в рабочее время.</span></div>`;
        formEl.reset();
        resetFileUi();
      } catch (err) {
        const customMsg = err && err.name === "AbortError" ? "Превышено время ожидания. " : "";
        if (statusBox) statusBox.innerHTML = `<div role="alert" class="form-status-error">${customMsg}Не удалось отправить заявку. Попробуйте ещё раз или свяжитесь с нами по телефону <a href="tel:${SITE_CONTACTS.phoneLink}">${SITE_CONTACTS.phoneDisplay}</a> или <a href="tel:${SITE_CONTACTS.phone2Link}">${SITE_CONTACTS.phone2Display}</a>.</div>`;
      } finally {
        window.clearTimeout(timeoutId);
        submitting = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Отправить заявку";
        }
      }
    });
  }

  // Photo rotators
  let activeRotatorTimers = [];
  function clearPhotoRotators() {
    activeRotatorTimers.forEach((id) => window.clearInterval(id));
    activeRotatorTimers = [];
  }
  function initPhotoRotators() {
    clearPhotoRotators();
    document.querySelectorAll("[data-photo-rotator]").forEach((el) => {
      const frame = el.matches(".photo-rotator-frame") ? el : el.querySelector("[data-rotator-frame]");
      const captionEl = el.querySelector("[data-rotator-caption]");
      const cap0 = el.getAttribute("data-caption-0");
      const cap1 = el.getAttribute("data-caption-1");
      if (!frame) return;
      let isAlt = false;
      let timerId = null;
      function applySlide(nextAlt) {
        isAlt = nextAlt;
        frame.classList.toggle("is-alt", isAlt);
        if (captionEl && cap0 !== null && cap1 !== null) {
          captionEl.textContent = isAlt ? cap1 : cap0;
        }
      }
      function stopTimer() {
        if (timerId !== null) {
          window.clearInterval(timerId);
          activeRotatorTimers = activeRotatorTimers.filter((id) => id !== timerId);
          timerId = null;
        }
      }
      function startTimer() {
        stopTimer();
        timerId = window.setInterval(() => applySlide(!isAlt), 5000);
        activeRotatorTimers.push(timerId);
      }
      el.addEventListener("mouseenter", () => { stopTimer(); applySlide(!isAlt); });
      el.addEventListener("mouseleave", startTimer);
      el.addEventListener("click", () => { applySlide(!isAlt); startTimer(); });
      el.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        applySlide(!isAlt);
        startTimer();
      });
      startTimer();
    });
  }

  // Modals
  const requestModal = document.getElementById("request-modal");
  const requestModalBody = document.getElementById("request-modal-body");
  const closeRequestModalBtn = document.getElementById("close-request-modal");
  const legalModal = document.getElementById("legal-modal");
  const legalModalTitle = document.getElementById("legal-modal-title");
  const legalModalContent = document.getElementById("legal-modal-content");
  const closeLegalModalBtn = document.getElementById("close-legal-modal");

  function openRequestModal(productName) {
    if (!requestModal || !requestModalBody) return;
    requestModalBody.innerHTML = buildLeadFormHtml("catalog", productName);
    requestModal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    const form = requestModalBody.querySelector("form[data-lead-form]");
    if (form) bindLeadForm(form, true);
    reachGoal("request_modal_open", { product: productName || "" });
  }
  function closeRequestModal() {
    if (!requestModal) return;
    requestModal.classList.add("hidden");
    if (requestModalBody) requestModalBody.innerHTML = "";
    document.body.style.overflow = "";
  }
  function openLegalModal(docType) {
    if (!legalModal) return;
    const isPrivacy = docType === "privacy";
    if (legalModalTitle) legalModalTitle.textContent = isPrivacy ? "Политика конфиденциальности" : "Согласие на обработку персональных данных";
    if (legalModalContent) {
      legalModalContent.innerHTML = isPrivacy
        ? `<p>1. Настоящая Политика определяет порядок обработки и защиты персональных данных пользователей сайта LEM Solutions RU в соответствии с Федеральным законом от 27.07.2006 № 152-ФЗ «О персональных данных».</p>
           <p>2. Персональные данные (имя, контактный телефон, адрес электронной почты, содержание обращения) собираются исключительно при добровольном заполнении форм обратной связи на сайте.</p>
           <p>3. Цель обработки — обратная связь с пользователем, консультация по продукции, расчёт стоимости и подготовка коммерческого предложения.</p>
           <p>4. Оператор принимает необходимые правовые, организационные и технические меры для защиты персональных данных от неправомерного доступа и не передаёт их третьим лицам, за исключением случаев, предусмотренных законодательством РФ.</p>
           <p>5. По вопросам отзыва согласия или удаления данных вы можете обратиться по электронной почте: <strong>${escapeHtml(SITE_CONTACTS.email)}</strong>.</p>`
        : `<p>Оставляя заявку на сайте LEM Solutions RU и проставляя отметку в поле согласия, пользователь свободно, своей волей и в своём интересе даёт согласие на обработку указанных персональных данных (имя, номер телефона, адрес электронной почты).</p>
           <p>Обработка включает сбор, запись, систематизацию, хранение, уточнение, использование для связи с пользователем и удаление после достижения целей обработки.</p>
           <p>Согласие действует до момента достижения целей обработки или до его отзыва путём направления уведомления на адрес <strong>${escapeHtml(SITE_CONTACTS.email)}</strong>.</p>`;
    }
    legalModal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }
  function closeLegalModal() {
    if (!legalModal) return;
    legalModal.classList.add("hidden");
    document.body.style.overflow = "";
  }

  // Global events
  document.addEventListener("click", (event) => {
    const reqBtn = event.target.closest("[data-request]");
    if (reqBtn) {
      openRequestModal(reqBtn.getAttribute("data-request"));
      return;
    }
    const legalBtn = event.target.closest("[data-legal]");
    if (legalBtn) {
      openLegalModal(legalBtn.getAttribute("data-legal"));
      return;
    }
    const swapCard = event.target.closest("[data-swap-card]");
    if (swapCard) {
      swapCard.classList.toggle("is-swapped");
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const swapCard = event.target.closest("[data-swap-card]");
    if (swapCard) {
      event.preventDefault();
      swapCard.classList.toggle("is-swapped");
    }
  });

  if (closeRequestModalBtn) closeRequestModalBtn.addEventListener("click", closeRequestModal);
  if (requestModal) requestModal.addEventListener("mousedown", (e) => { if (e.target === requestModal) closeRequestModal(); });
  if (closeLegalModalBtn) closeLegalModalBtn.addEventListener("click", closeLegalModal);
  if (legalModal) legalModal.addEventListener("mousedown", (e) => { if (e.target === legalModal) closeLegalModal(); });

  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (legalModal && !legalModal.classList.contains("hidden")) closeLegalModal();
    else if (requestModal && !requestModal.classList.contains("hidden")) closeRequestModal();
  });

  // Init on DOM ready
  document.addEventListener("DOMContentLoaded", () => {
    const yearEl = document.getElementById("footer-year");
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());

    // Цели по просмотру страниц (для воронки)
    const path = window.location.pathname;
    if (path.endsWith("catalog.html") || path.endsWith("/catalog")) {
      reachGoal("view_catalog");
    } else if (path.endsWith("contacts.html") || path.endsWith("/contacts")) {
      reachGoal("view_contacts");
    } else if (path.endsWith("about.html") || path.endsWith("/about")) {
      reachGoal("view_about");
    } else {
      reachGoal("view_home");
    }

    setMessengerLink("footer-tg-link", SITE_CONTACTS.telegramUrl);
    setMessengerLink("footer-wa-link", SITE_CONTACTS.whatsappUrl);
    setMessengerLink("footer-max-link", SITE_CONTACTS.maxUrl);
    setMessengerLink("contact-tg-link", SITE_CONTACTS.telegramUrl);
    setMessengerLink("contact-wa-link", SITE_CONTACTS.whatsappUrl);
    setMessengerLink("contact-max-link", SITE_CONTACTS.maxUrl);
    setMessengerLink("contact-vk-link", SITE_CONTACTS.vkUrl);

    // Bind forms that are already in the page
    document.querySelectorAll("form[data-lead-form]").forEach((form) => bindLeadForm(form, false));

    // Цели Яндекс Метрики: клики по телефонам и мессенджерам
    document.addEventListener("click", (e) => {
      const a = e.target.closest("a");
      if (!a) return;
      const href = (a.getAttribute("href") || "").toLowerCase();
      if (href.startsWith("tel:")) {
        reachGoal("phone_click", { phone: href });
      } else if (href.includes("wa.me") || href.includes("whatsapp")) {
        reachGoal("whatsapp_click");
      } else if (href.includes("t.me") || href.includes("telegram")) {
        reachGoal("telegram_click");
      } else if (href.includes("max.ru")) {
        reachGoal("max_click");
      } else if (href.includes("vk.ru") || href.includes("vk.com")) {
        reachGoal("vk_click");
      }
    });

    initPhotoRotators();

    // Mobile menu
    const mobileMenuToggle = document.getElementById("mobile-menu-toggle");
    const mobileNav = document.getElementById("mobile-nav");
    const iconMenu = document.getElementById("icon-menu");
    const iconClose = document.getElementById("icon-close");
    if (mobileMenuToggle && mobileNav) {
      mobileMenuToggle.addEventListener("click", () => {
        const isOpen = !mobileNav.classList.contains("hidden");
        mobileNav.classList.toggle("hidden", isOpen);
        if (iconMenu) iconMenu.classList.toggle("hidden", !isOpen);
        if (iconClose) iconClose.classList.toggle("hidden", isOpen);
        mobileMenuToggle.setAttribute("aria-expanded", String(!isOpen));
      });
    }
  });

  // Expose for dynamic use if needed
  window.LEM = { SITE_CONTACTS, buildTeamSectionHtml, buildLeadFormHtml, openRequestModal };
})();
