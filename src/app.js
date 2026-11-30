import { DATA } from "./data/appData.js";
import { state, resetState } from "./state/appState.js";
import { signIn, signUp, signOut, getCurrentSession } from "./services/authService.js";
import { getProfile, updateProfile } from "./services/profileService.js";
import { loadProgress, saveStageProgress } from "./services/progressService.js";
import { listDocuments, uploadDocument, deleteDocument } from "./services/documentService.js";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}
function icon(name, className = "") {
  return `<i data-lucide="${name}"${className ? ` class="${className}"` : ""} aria-hidden="true"></i>`;
}
function refreshIcons() {
  if (window.lucide) window.lucide.createIcons();
}
function getStage(id) { return DATA.stages.find(stage => stage.id === id); }
function statusBadge(status) {
  const [style, glyph] = DATA.statusStyles[status] || DATA.statusStyles["pendiente"];
  return `<span class="status-badge ${style}">${icon(glyph)}${DATA.statusLabels[status] || "Pendiente"}</span>`;
}
function getStageProgress(stage) {
  const checked = state.checklist[stage.id] || [];
  const total = stage.requirements.length;
  const completed = stage.requirements.reduce((count, _, index) => count + (checked.includes(index) ? 1 : 0), 0);
  return { total, completed, pending: Math.max(0, total - completed) };
}
function isStageStarted(stage) {
  return (state.checklist[stage.id] || []).length > 0 || state.documents.some(doc => doc.stageId === stage.id);
}
function getStageStatus(stage) {
  const stageDocs = state.documents.filter(doc => doc.stageId === stage.id);
  if (stageDocs.some(doc => doc.documentType === "resultado")) return "resultado-registrado";
  if (stageDocs.some(doc => doc.documentType === "presentacion")) return "en-tramite";
  const progress = getStageProgress(stage);
  if (progress.total > 0 && progress.completed === progress.total) return "lista-tramite";
  if (isStageStarted(stage)) return "en-preparacion";
  return "pendiente";
}
function recommend(answers) {
  const score = (answers.socios === "si" ? 2 : 0) + (answers.patrimonio === "si" ? 2 : 0) + (answers.capital === "si" ? 1 : 0);
  return score >= 2 ? "sac" : "ruc10";
}
function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.remove("hidden");
  window.clearTimeout(showToast.timeoutId);
  showToast.timeoutId = window.setTimeout(() => toast.classList.add("hidden"), 3400);
}
function visibleStages() {
  return DATA.stages.filter(stage => {
    if (state.figure === "ruc10" && !stage.appliesToRuc10) return false;
    if (stage.requiresEstablishment && state.profile?.business_profile?.has_establishment === false) return false;
    return true;
  });
}

/* Acceso y carga del espacio de trabajo */
async function enterApp(mode = "guest", user = null) {
  resetState(mode, user);
  if (mode === "account" && user) await hydrateAccount(user);
  else state.view = "diagnosis";
  $("#login-screen").classList.add("hidden");
  $("#app-shell").classList.remove("hidden");
  renderNav();
  renderProgressTab();
  renderVault();
  renderGuides();
  updateIdentity();
  refreshIcons();
  window.scrollTo({ top: 0, behavior: "instant" });
}
async function hydrateAccount(user) {
  const profile = await getProfile(user.id);
  state.profile = profile || { nombre_mype: "", legal_figure: null, diagnostic_answers: {}, business_profile: {} };
  state.profile.business_profile ||= {};
  state.figure = state.profile.legal_figure || null;
  state.answers = state.profile.diagnostic_answers || {};
  state.view = !state.figure ? "diagnosis" : (state.profile.business_profile.setup_completed ? "board" : "profile");
  const progress = await loadProgress(user.id);
  state.statuses = progress.statuses;
  state.checklist = progress.checklist;
  state.documents = await listDocuments(user.id);
  for (const stage of DATA.stages) state.statuses[stage.id] = getStageStatus(stage);
}
function updateIdentity() {
  const email = state.mode === "account" ? (state.user?.email || "Cuenta personal") : "Invitado demo";
  const business = state.profile?.nombre_mype || "Tu emprendimiento";
  $("#header-business").textContent = business;
  $("#session-chip").innerHTML = `<span class="demo-dot"></span> ${state.mode === "account" ? "Cuenta personal" : "Invitado demo"}`;
  $("#user-avatar").textContent = state.mode === "account" ? email.slice(0,2).toUpperCase() : "IN";
  $("#menu-user-label").textContent = state.mode === "account" ? "Cuenta personal" : "Sesión de invitado";
  $("#menu-user-email").textContent = email;
  $("#sidebar-mode-label").textContent = state.mode === "account" ? "Cuenta conectada" : "Modo demostración";
  const project = $("#header-business"); if (project) project.title = business;
}
function toggleProfileMenu(force) {
  const menu = $("#profile-menu");
  const open = typeof force === "boolean" ? force : menu.classList.contains("hidden");
  menu.classList.toggle("hidden", !open);
  $("#user-avatar").setAttribute("aria-expanded", String(open));
}
async function logout() {
  try { if (state.mode === "account") await signOut(); } catch (error) { showToast(error.message); return; }
  resetState("guest");
  closeModal(false);
  toggleProfileMenu(false);
  $("#app-shell").classList.add("hidden");
  $("#login-screen").classList.remove("hidden");
  $("#login-form").reset();
  $("#login-feedback").textContent = "";
  $("#sidebar").classList.remove("mobile-open");
  state.mobileMenuOpen = false;
  window.scrollTo({ top: 0, behavior: "instant" });
  refreshIcons();
}

/* Navegación por pestañas */
function renderNav() {
  const build = (mobile = false) => DATA.navItems.map(item => {
    const active = item.id === state.activeTab;
    return `<li><button type="button" data-tab="${item.id}" class="nav-button ${active ? "active" : ""}" ${active ? 'aria-current="page"' : ""}>
      ${icon(item.icon)}<span>${mobile ? item.shortLabel : item.label}</span></button></li>`;
  }).join("");
  $("#sidebar-nav").innerHTML = build(false);
  $("#mobile-nav").innerHTML = build(true);
  refreshIcons();
}
function setTab(tab) {
  if (!DATA.navItems.some(item => item.id === tab)) return;
  state.activeTab = tab;
  $("[data-tab-panel=progreso]").classList.toggle("hidden", tab !== "progreso");
  $("[data-tab-panel=boveda]").classList.toggle("hidden", tab !== "boveda");
  $("[data-tab-panel=guias]").classList.toggle("hidden", tab !== "guias");
  renderNav();
  if (tab === "progreso") renderProgressTab();
  if (tab === "boveda") renderVault();
  if (tab === "guias") renderGuides();
  $("#sidebar").classList.remove("mobile-open");
  state.mobileMenuOpen = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* Diagnóstico, resultado y creación del perfil: pantallas independientes */
function renderWizard() {
  const answered = DATA.questions.filter(question => state.answers[question.id]).length;
  const complete = answered === DATA.questions.length;
  const questionsHtml = DATA.questions.map((question, index) => {
    const options = [{ value: "si", label: question.yes }, { value: "no", label: question.no }];
    return `<article class="question-card"><div class="question-top"><span class="question-number">${index + 1}</span><div>
      <h3>${question.question}</h3><p>${question.help}</p></div></div>
      <div class="answer-options">${options.map(option => `<label class="answer-option"><input type="radio" name="${question.id}" value="${option.value}" ${state.answers[question.id] === option.value ? "checked" : ""}>${option.label}</label>`).join("")}</div>
    </article>`;
  }).join("");
  $("#wizard").innerHTML = `<div class="page-heading"><span class="page-kicker">Paso 1 · Conoce tu situación</span><h2>Diagnóstico inicial</h2>
    <p>Responde estas preguntas para recibir una primera orientación sobre la forma de organizar tu emprendimiento. Este diagnóstico no registra todavía los datos del negocio.</p></div>
    <div class="hero-strip"><div><h3>Primero entendemos tu situación</h3><p>La recomendación se basa en tus respuestas. Después podrás identificar tu emprendimiento y completar la información que ayudará a contextualizar tu ruta.</p></div><div class="hero-icon">${icon("clipboard-list")}</div></div>
    <div class="diagnosis-layout"><div><div class="diagnosis-progress-head"><h3 class="section-title">Preguntas de diagnóstico</h3><span class="muted-copy">${answered} de ${DATA.questions.length} respondidas</span></div>
    <div class="diagnosis-progress"><span style="width:${answered / DATA.questions.length * 100}%"></span></div><div class="question-list">${questionsHtml}</div>
    ${complete ? `<div class="diagnosis-next"><span>${icon("check-circle-2")} Has completado el diagnóstico.</span><button type="button" class="btn-solid" id="view-result-btn">Ver resultado ${icon("arrow-right")}</button></div>` : `<p class="muted-copy diagnosis-hint">Completa todas las preguntas para continuar.</p>`}</div>
    <aside class="diagnosis-aside"><div class="aside-icon">${icon("route")}</div><h3>¿Qué sigue después?</h3><ol><li><strong>Resultado</strong><span>Conocerás la orientación inicial obtenida.</span></li><li><strong>Mi emprendimiento</strong><span>Crearás un nombre y completarás sus datos.</span></li><li><strong>Mi progreso</strong><span>Consultarás las etapas y registrarás tus avances.</span></li></ol></aside></div>`;
  refreshIcons();
}
function renderDiagnosisResult() {
  const figure = state.figure || recommend(state.answers);
  const info = DATA.legalFigures[figure];
  $("#diagnosis-result").innerHTML = `<div class="page-heading"><span class="page-kicker">Paso 2 · Resultado</span><h2>Tu orientación inicial</h2><p>Esta recomendación se obtuvo a partir de las respuestas del diagnóstico. Aún no se ha creado el perfil del emprendimiento.</p></div>
    <div class="result-layout"><section class="recommend-card result-recommend" aria-live="polite"><span class="recommend-label">Alternativa sugerida</span><h3>${info.title}</h3><p>${info.summary}</p><ul>${info.highlights.map(item => `<li>${icon("check-circle-2")}${item}</li>`).join("")}</ul>
      <div class="warning-box" style="margin-top:18px;margin-bottom:0">${icon("info")}<span>Es una orientación preliminar, no una determinación legal o tributaria. Antes de decidir, revisa las condiciones de tu actividad y consulta fuentes oficiales o asesoría especializada.</span></div></section>
      <aside class="result-side"><div class="aside-icon">${icon("lightbulb")}</div><h3>¿Por qué aparece esta alternativa?</h3><p>La plataforma interpreta tus respuestas sobre socios, separación patrimonial y aportes de capital. La recomendación puede requerir revisión según las características concretas de tu negocio.</p><button type="button" class="btn-outline w-full" id="edit-diagnosis-btn">${icon("arrow-left")} Revisar mis respuestas</button></aside></div>
    <div class="flow-actions"><button type="button" class="btn-solid" id="continue-profile-btn">Continuar: crear mi emprendimiento ${icon("arrow-right")}</button></div>`;
  refreshIcons();
}
function renderBusinessProfile() {
  const bp = state.profile.business_profile || {};
  const editing = state.profileEditMode;
  const name = state.profile.nombre_mype && state.profile.nombre_mype !== "Mi Bodega Pro" && state.profile.nombre_mype !== "Mi emprendimiento" ? state.profile.nombre_mype : "";
  const establishment = bp.has_establishment === false ? "no" : (bp.has_establishment === true ? "si" : "");
  $("#business-setup").innerHTML = `<div class="page-heading"><span class="page-kicker">${editing ? "Mi espacio · Configuración" : "Paso 3 · Identifica tu negocio"}</span><h2>${editing ? "Mi emprendimiento" : "Crea el perfil de tu emprendimiento"}</h2><p>${editing ? "Actualiza los datos que contextualizan tu ruta de formalización." : "Como cuando eliges un nombre de usuario, asigna una identidad a tu emprendimiento. Podrás modificar estos datos después."}</p></div>
    <div class="profile-form-layout"><section class="panel-card profile-form-card"><div class="profile-form-intro"><span class="profile-form-icon">${icon("store")}</span><div><h3>Datos del emprendimiento</h3><p>El nombre es una identificación dentro de FormalízatePE; no equivale a una reserva ni a una inscripción registral.</p></div></div>
      <form id="business-profile-form" class="profile-form">
        <div class="field-group"><label for="business-name">Nombre de tu emprendimiento <span>*</span></label><input id="business-name" name="nombre_mype" type="text" maxlength="60" placeholder="Ej. Mi Bodega Pro" value="${escapeHtml(name)}" required><small>Este nombre aparecerá en la barra superior y en tu espacio de seguimiento.</small></div>
        <div class="field-group"><label for="business-activity">Actividad o rubro</label><input id="business-activity" name="activity" type="text" maxlength="100" placeholder="Ej. Venta de abarrotes, confección, servicios digitales" value="${escapeHtml(bp.activity || "")}"><small>Ayuda a reconocer el tipo de actividad que deseas formalizar.</small></div>
        <div class="field-group"><label for="business-district">Distrito donde opera o planea operar</label><input id="business-district" name="district" type="text" maxlength="80" placeholder="Ej. San Juan de Lurigancho" value="${escapeHtml(bp.district || "")}"><small>Se utiliza como referencia para que consultes la información municipal correspondiente.</small></div>
        <div class="field-group"><label for="business-status">Situación actual</label><select id="business-status" name="operation_status"><option value="idea" ${(!bp.operation_status || bp.operation_status === "idea") ? "selected" : ""}>Estoy en idea o planificación</option><option value="inicio" ${bp.operation_status === "inicio" ? "selected" : ""}>Estoy iniciando actividades</option><option value="operando" ${bp.operation_status === "operando" ? "selected" : ""}>El negocio ya está operando</option></select></div>
        <fieldset class="field-group fieldset-group"><legend>¿Tu negocio funcionará en un establecimiento físico?</legend><div class="answer-options profile-options"><label class="answer-option"><input type="radio" name="has_establishment" value="si" ${establishment === "si" ? "checked" : ""} required>Sí, tendrá un local</label><label class="answer-option"><input type="radio" name="has_establishment" value="no" ${establishment === "no" ? "checked" : ""} required>No, será virtual o sin local abierto al público</label></div><small>Esta respuesta permite mostrar u omitir la etapa de licencia de funcionamiento en la ruta demostrativa. Verifica siempre las obligaciones aplicables a tu actividad.</small></fieldset>
        <div class="profile-form-actions">${editing ? `<button type="button" class="btn-outline" id="cancel-profile-btn">Cancelar</button>` : `<button type="button" class="btn-outline" id="back-result-btn">Volver al resultado</button>`}<button type="submit" class="btn-solid">${editing ? "Guardar cambios" : "Crear perfil y generar ruta"} ${icon("arrow-right")}</button></div>
      </form></section><aside class="profile-side"><div class="aside-icon">${icon("shield-check")}</div><h3>Tu información tiene un propósito</h3><ul><li><strong>Nombre</strong><span>Identifica tu espacio de trabajo dentro de la plataforma.</span></li><li><strong>Actividad y distrito</strong><span>Dan contexto a las consultas y referencias que debes revisar.</span></li><li><strong>Establecimiento</strong><span>Ayuda a determinar si se muestra la etapa municipal en esta ruta de seguimiento.</span></li></ul><p class="muted-copy">${state.mode === "account" ? "Los cambios se guardarán en tu cuenta." : "En modo invitado, los cambios solo se conservarán durante esta sesión."}</p></aside></div>`;
  refreshIcons();
}
function renderAccountScreen() {
  const email = state.mode === "account" ? state.user?.email || "No disponible" : "Sesión de invitado";
  $("#account-screen").innerHTML = `<div class="page-heading"><span class="page-kicker">Configuración personal</span><h2>Mi cuenta</h2><p>Consulta la información de acceso a esta sesión.</p></div>
    <section class="panel-card account-card"><div class="account-avatar">${icon("user-round")}</div><div><span class="muted-copy">Tipo de acceso</span><strong>${state.mode === "account" ? "Cuenta personal" : "Modo invitado"}</strong></div><div><span class="muted-copy">Correo electrónico</span><strong>${escapeHtml(email)}</strong></div><p class="muted-copy">${state.mode === "account" ? "Tu perfil del emprendimiento y el seguimiento se guardan en esta cuenta." : "El modo invitado es temporal. Para conservar el perfil y el avance después de cerrar la sesión, ingresa con una cuenta."}</p><div class="account-actions"><button type="button" class="btn-outline" id="account-back-btn">Volver a Mi Progreso</button><button type="button" class="btn-outline" id="account-logout-btn">${icon("log-out")} Cerrar sesión</button></div></section>`;
  refreshIcons();
}
function renderProgressTab() {
  const views = { diagnosis: "wizard", result: "diagnosis-result", profile: "business-setup", board: "board", account: "account-screen" };
  Object.entries(views).forEach(([view, id]) => $("#" + id).classList.toggle("hidden", state.view !== view));
  if (state.view === "diagnosis") renderWizard();
  if (state.view === "result") renderDiagnosisResult();
  if (state.view === "profile") renderBusinessProfile();
  if (state.view === "board") renderBoard();
  if (state.view === "account") renderAccountScreen();
  updateIdentity();
}
async function persistProfile(changes) {
  if (state.mode !== "account") return;
  try {
    state.profile = await updateProfile(state.user.id, changes);
    state.profile.business_profile ||= {};
  } catch (error) {
    const message = error.message?.includes("business_profile") ? "Falta aplicar la actualización de base de datos indicada en supabase-setup.sql. Ejecuta el SQL y vuelve a guardar." : error.message;
    throw new Error(message);
  }
}
async function saveBusinessProfile(event) {
  event.preventDefault();
  // El submit está delegado en #business-setup (un DIV que contiene
  // el formulario renderizado dinámicamente). currentTarget es ese DIV;
  // el formulario real es event.target.
  const form = event.target instanceof HTMLFormElement
    ? event.target
    : event.target.closest("#business-profile-form");
  if (!form || form.id !== "business-profile-form") return;
  const formData = new FormData(form);
  const name = String(formData.get("nombre_mype") || "").trim();
  const hasEstablishment = formData.get("has_establishment");
  if (!name) { $("#business-name").focus(); return; }
  if (!hasEstablishment) { showToast("Indica si tu emprendimiento tendrá un establecimiento físico."); return; }
  const previous = state.profile.business_profile || {};
  const nextBusinessProfile = {
    ...previous,
    activity: String(formData.get("activity") || "").trim(),
    district: String(formData.get("district") || "").trim(),
    operation_status: String(formData.get("operation_status") || "idea"),
    has_establishment: hasEstablishment === "si",
    setup_completed: true,
    updated_at: new Date().toISOString()
  };
  const routeChanged = previous.setup_completed && previous.has_establishment !== nextBusinessProfile.has_establishment;
  const changes = { nombre_mype: name, business_profile: nextBusinessProfile };
  try {
    if (state.mode === "account") await persistProfile(changes);
    else state.profile = { ...state.profile, ...changes };
  } catch (error) { showToast(`No se pudieron guardar los datos: ${error.message}`); return; }
  state.profileEditMode = false;
  state.view = "board";
  renderProgressTab();
  renderVault();
  showToast(routeChanged ? "Perfil actualizado. La ruta se ajustó y se conservó tu historial de avance." : (state.mode === "account" ? "Perfil del emprendimiento guardado en tu cuenta." : "Perfil creado para esta sesión de demostración."));
}

/* Tarjetas de etapas */
function renderBoard() {
  const stages = visibleStages();
  const totalRequirements = stages.reduce((sum, stage) => sum + stage.requirements.length, 0);
  const completedRequirements = stages.reduce((sum, stage) => sum + getStageProgress(stage).completed, 0);
  const percent = totalRequirements ? Math.round(completedRequirements / totalRequirements * 100) : 0;
  const readyStages = stages.filter(stage => getStageStatus(stage) === "lista-tramite").length;
  const cards = stages.map(stage => {
    const status = getStageStatus(stage);
    const progress = getStageProgress(stage);
    const started = isStageStarted(stage);
    const pendingIndicator = !started ? "" : (progress.pending > 0
      ? `<span class="stage-pending-count" aria-label="${progress.pending} requisitos pendientes" title="${progress.pending} requisitos pendientes">${progress.pending}</span>`
      : `<span class="stage-ready-indicator" aria-label="${status === "resultado-registrado" ? "Resultado registrado" : status === "en-tramite" ? "En trámite" : "Preparación completa"}" title="${status === "resultado-registrado" ? "Resultado registrado" : status === "en-tramite" ? "En trámite" : "Preparación completa"}">${icon(status === "resultado-registrado" ? "file-check-2" : status === "en-tramite" ? "file-clock" : "check")}</span>`);
    return `<li><button type="button" class="stage-card w-full" data-open-stage="${stage.id}" aria-label="Abrir etapa ${stage.title}. ${started ? `${progress.pending} requisitos pendientes.` : "Sin iniciar."}">
      ${pendingIndicator}<div class="stage-card-top"><span class="stage-number">${stage.step.toString().padStart(2, "0")}</span>${statusBadge(status)}</div>
      <h3>${stage.title}</h3><div class="stage-entity">${icon("landmark")}${stage.entity}</div>
      <div class="stage-card-footer"><span>${progress.completed} de ${progress.total} requisitos</span><strong>${!started ? "Sin iniciar" : (progress.pending ? `${progress.pending} pendientes` : status === "resultado-registrado" ? "Resultado registrado" : status === "en-tramite" ? "En trámite" : "Preparada")}</strong></div>
      <div class="stage-status-caption">Consultar etapa ${icon("arrow-up-right")}</div>
    </button></li>`;
  }).join("");
  const bp = state.profile.business_profile || {};
  const operationLabels = { idea: "En planificación", inicio: "En inicio de actividades", operando: "En operación" };
  const contextLine = [bp.activity, bp.district ? `Referencia: ${bp.district}` : "", bp.operation_status ? operationLabels[bp.operation_status] : ""].filter(Boolean).join(" · ");
  const hiddenMunicipal = bp.has_establishment === false;
  $("#board").innerHTML = `<div class="page-heading"><span class="page-kicker">Tu ruta personalizada</span><h2>Mi progreso</h2>
    <p>Prepara los requisitos de cada etapa, adjunta evidencia y consulta el avance que calcula el sistema.</p></div>
    <div class="hero-strip"><div><h3>${escapeHtml(state.profile.nombre_mype || "Mi emprendimiento")} · ${DATA.legalFigures[state.figure].title}</h3><p>${escapeHtml(contextLine || "Ruta construida a partir del diagnóstico y los datos de tu emprendimiento.")} Las etapas son orientativas; confirma los requisitos y condiciones vigentes con la entidad responsable.</p></div><div class="hero-icon">${icon("route")}</div></div>
    ${hiddenMunicipal ? `<div class="notice">${icon("info")}<span>La etapa de licencia de funcionamiento no se muestra porque indicaste que no tendrás un establecimiento físico. Si cambia esta condición, puedes actualizarla desde <strong>Mi emprendimiento</strong>. Esto no descarta otras obligaciones que puedan corresponder.</span></div>` : ""}
    <div class="panel-card progress-summary"><div><div class="percent tabular-nums">${percent}%</div><div class="percent-label">${completedRequirements} de ${totalRequirements} requisitos preparados</div><div class="percent-label">${readyStages} de ${stages.length} etapas listas para realizar el trámite</div></div><div class="progress-track" role="progressbar" aria-label="Requisitos de preparación completados" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><div class="progress-fill" style="width:${percent}%"></div></div>
      <button id="restart-btn" type="button" class="btn-outline">${icon("rotate-ccw")}Revisar diagnóstico</button></div>
    <div class="list-header"><div><h3 class="section-title">Etapas de tu proceso</h3><p class="muted-copy" style="margin-top:5px">Los indicadores aparecen cuando comienzas a trabajar en una etapa.</p></div><span class="muted-copy">${stages.length} etapas en esta ruta</span></div>
    <ol class="stage-grid">${cards}</ol>
    ${state.figure === "ruc10" ? `<p class="optional-note">En esta ruta demostrativa se omiten las etapas de constitución de persona jurídica. La aplicación real deberá verificar otras obligaciones que puedan corresponder a tu actividad y ubicación.</p>` : ""}`;
  refreshIcons();
}

/* Modal guiado: 1 requisitos, 2 expediente, 3 resumen */
function renderModal() {
  const stage = getStage(state.openStageId);
  if (!stage) return;
  const checked = state.checklist[stage.id] || [];
  const docs = state.documents.filter(doc => doc.stageId === stage.id);
  const progress = getStageProgress(stage);
  const omitted = progress.pending;
  const calculatedStatus = getStageStatus(stage);
  const phase = state.modalPhase;

  const stepper = [
    ["1", "Preparación"], ["2", "Expediente"], ["3", "Resumen"]
  ].map(([number, label], index) => {
    const n = index + 1;
    const cls = n === phase ? "active" : (n < phase ? "done" : "");
    return `${index ? '<span class="stepper-line"></span>' : ""}<button type="button" class="stepper-step ${cls}" data-phase="${n}" aria-current="${n === phase ? "step" : "false"}"><span class="stepper-circle">${n < phase ? icon("check") : number}</span><span>${label}</span></button>`;
  }).join("");

  const requirements = stage.requirements.map((requirement, index) => `<li><label class="checklist-item">
    <input type="checkbox" data-req-index="${index}" ${checked.includes(index) ? "checked" : ""}>
    <span>${escapeHtml(requirement)}</span></label></li>`).join("");

  const typeLabels = { preparacion: "Preparación", presentacion: "Comprobante de presentación", resultado: "Resultado del trámite" };
  const docsHtml = docs.length ? `<ul class="uploaded-list">${docs.map(doc => `<li class="uploaded-item">${icon("file-text")}<span title="${escapeHtml(doc.name)}">${escapeHtml(doc.name)}<small class="doc-type-label">${typeLabels[doc.documentType] || "Preparación"}</small></span><small>${doc.sizeKb} KB</small><button type="button" class="document-action" data-doc-view="${escapeHtml(doc.id)}" aria-label="Visualizar ${escapeHtml(doc.name)}" ${doc.url ? "" : "disabled"}>${icon("eye")}</button><a class="document-action" href="${doc.downloadUrl || doc.url || "#"}" ${doc.downloadUrl || doc.url ? `download="${escapeHtml(doc.name)}"` : "tabindex=\"-1\""} aria-label="Descargar ${escapeHtml(doc.name)}">${icon("download")}</a><button type="button" class="document-action danger-action" data-doc-delete="${escapeHtml(doc.id)}" aria-label="Eliminar ${escapeHtml(doc.name)}">${icon("trash-2")}</button></li>`).join("")}</ul>` : `<p class="muted-copy" style="margin-top:12px">Todavía no se han adjuntado archivos a esta etapa.</p>`;

  let content = "";
  if (phase === 1) {
    content = `<h3 class="phase-title">Preparación de requisitos</h3>
      <p class="phase-description">Marca las condiciones y documentos con los que ya cuentas para preparar esta etapa. Estas casillas registran tu declaración y no constituyen una verificación de la entidad; contrasta siempre la lista con la fuente oficial.</p>
      <div class="check-count">${progress.completed} de ${stage.requirements.length} requisitos preparados</div><ul class="checklist">${requirements}</ul>`;
  } else if (phase === 2) {
    const allowedTypes = stage.documentTypes || ["preparacion", "presentacion", "resultado"];
    const typeOptions = allowedTypes.map(type => `<option value="${type}">${typeLabels[type]}</option>`).join("");
    const exampleCards = allowedTypes.map(type => `<div class="document-example-item"><strong>${typeLabels[type]}</strong><p>${escapeHtml(stage.documentExamples?.[type] || "Adjunta el documento que corresponda a esta etapa.")}</p></div>`).join("");
    content = `<h3 class="phase-title">Expediente digital</h3>
      <p class="phase-description">Conserva aquí los documentos que preparaste, los comprobantes que recibiste y los resultados del procedimiento. Adjuntar un archivo actualiza el seguimiento según su categoría.</p>
      <div class="upload-note">${icon("info")} ${state.mode === "account" ? "Los archivos se guardan de forma privada en tu cuenta." : "En modo invitado, los archivos solo se conservan durante esta sesión del navegador."} No todos los trámites generan documentos descargables.</div>
      <div class="document-example"><button type="button" class="example-toggle" id="toggle-document-example" aria-expanded="false">${icon("eye")} Ver ejemplo de documentos ${icon("chevron-down")}</button><div id="document-example-content" class="document-example-content hidden">${exampleCards}<p class="muted-copy">Son ejemplos orientativos, no formatos oficiales. Consulta siempre las indicaciones de la entidad correspondiente.</p></div></div>
      <div class="field-group document-type-field"><label for="document-type">¿Qué tipo de documento vas a subir?</label><select id="document-type">${typeOptions}</select><small>El sistema utilizará esta categoría para actualizar el seguimiento de la etapa.</small></div>
      <label class="dropzone" id="dropzone"><span class="dropzone-icon">${icon("cloud-upload")}</span><strong>${escapeHtml(stage.uploadHint)}</strong><small>Arrastra y suelta o haz clic · PDF, JPG o PNG · Máximo 10 MB por archivo</small><input id="file-input" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" class="sr-only"></label>
      ${docsHtml}`;
  } else {
    const alert = calculatedStatus === "resultado-registrado"
      ? `<div class="success-box">${icon("file-check-2")}<span>Se ha incorporado un documento clasificado como resultado del trámite. El sistema refleja que el resultado fue registrado por el usuario; no verifica su autenticidad ante la entidad.</span></div>`
      : calculatedStatus === "en-tramite"
        ? `<div class="upload-note">${icon("file-clock")} Se ha incorporado un comprobante de presentación. El seguimiento refleja la evidencia adjuntada, sin consultar directamente a la entidad.</div>`
        : omitted > 0
          ? `<div class="warning-box">${icon("alert-triangle")}<span><strong>Faltan ${omitted} ${omitted === 1 ? "requisito" : "requisitos"} por preparar.</strong> El estado permanecerá en preparación hasta que marques todos los requisitos aplicables. Revisa también las condiciones oficiales de la entidad.</span></div>`
          : `<div class="success-box">${icon("check-circle-2")}<span>Todos los requisitos de preparación de esta etapa están marcados. Esto indica que está lista para realizar el trámite, no que la entidad ya lo haya aprobado o culminado.</span></div>`;
    content = `${alert}<h3 class="phase-title">Resumen de la etapa</h3><p class="phase-description">Comprueba la información registrada. Al guardar, FormalízatePE calculará el estado según los requisitos marcados.</p>
      <div class="grid grid-cols-2 gap-3" style="margin-bottom:18px"><div class="panel-card" style="padding:14px"><span class="muted-copy">Requisitos preparados</span><strong style="display:block;font-size:1.25rem;margin-top:5px">${progress.completed}/${progress.total}</strong></div><div class="panel-card" style="padding:14px"><span class="muted-copy">Archivos adjuntos</span><strong style="display:block;font-size:1.25rem;margin-top:5px">${docs.length}</strong></div></div>
      <div class="calculated-status"><span class="muted-copy">Estado calculado por el sistema</span>${statusBadge(calculatedStatus)}</div>
      <p class="muted-copy" style="margin-top:12px">El sistema actualiza el seguimiento a partir de los requisitos y de la categoría de los documentos adjuntos. Esto registra la evidencia aportada por ti; no constituye una verificación directa de SUNARP, SUNAT o la municipalidad.</p>`;
  }

  $("#modal-body").innerHTML = `<div class="modal-head"><div class="modal-eyebrow">Etapa ${stage.step} · ${escapeHtml(stage.entity)}</div><h2 id="modal-title">${escapeHtml(stage.title)}</h2><p id="modal-description">${escapeHtml(stage.description)}</p>
    <div class="modal-meta"><span>${icon("wallet")}Costo: <strong>${escapeHtml(stage.cost)}</strong></span><span>${icon("clock-3")}Plazo: <strong>${escapeHtml(stage.duration)}</strong></span>${statusBadge(calculatedStatus)}</div></div>
    <div class="stepper" aria-label="Pasos del asistente">${stepper}</div>
    <div class="modal-content">${content}</div>
    <div class="modal-footer"><button type="button" class="btn-outline" data-modal-back ${phase === 1 ? "disabled" : ""}>${icon("arrow-left")}Atrás</button>
      <div class="modal-footer-right">${phase < 3 ? `<button type="button" class="btn-solid" data-modal-next>Siguiente ${icon("arrow-right")}</button>` : `<button type="button" class="btn-solid" id="save-stage-btn">${icon("check")}Guardar y Finalizar</button>`}</div></div>
    <div class="modal-links">${stage.links.map(link => `<a href="${link.href}" target="_blank" rel="noopener noreferrer">${escapeHtml(link.entity)} · ${escapeHtml(link.label)}${icon("external-link")}</a>`).join("")}</div>`;
  refreshIcons();
}
function openModal(stageId) {
  if (!getStage(stageId)) return;
  state.openStageId = stageId;
  state.modalPhase = 1;
  state.lastFocused = document.activeElement;
  renderModal();
  $("#stage-modal").classList.remove("hidden");
  document.body.classList.add("modal-open");
  $("#stage-modal .modal-close").focus();
}
function closeModal(restoreFocus = true) {
  state.openStageId = null;
  $("#stage-modal").classList.add("hidden");
  document.body.classList.remove("modal-open");
  if (restoreFocus && state.lastFocused && typeof state.lastFocused.focus === "function") state.lastFocused.focus();
}
function changePhase(phase) {
  if (!state.openStageId || phase < 1 || phase > 3) return;
  state.modalPhase = phase;
  renderModal();
  const stepButton = $(`#modal-body [data-phase="${phase}"]`);
  if (stepButton) stepButton.focus();
}
async function handleUpload(fileList) {
  const stageId = state.openStageId;
  if (!stageId || !fileList || !fileList.length) return;
  const documentType = $("#document-type")?.value || "preparacion";
  const stage = getStage(stageId);
  if (!(stage.documentTypes || ["preparacion", "presentacion", "resultado"]).includes(documentType)) {
    showToast("Selecciona una categoría válida para esta etapa."); return;
  }
  const accepted = [], rejected = [];
  for (const file of Array.from(fileList)) {
    const extOk = /\.(pdf|jpe?g|png)$/i.test(file.name);
    if (!extOk || file.size > 10 * 1024 * 1024) { rejected.push(file.name); continue; }
    try {
      let doc;
      if (state.mode === "account") doc = await uploadDocument(state.user.id, stageId, file, documentType);
      else doc = { id: `guest-${Date.now()}-${Math.random()}`, name: file.name, sizeKb: Math.max(1, Math.round(file.size / 1024)), stageId, documentType, uploadedAt: new Date().toLocaleDateString("es-PE", { day: "numeric", month: "short", year: "numeric" }), url: URL.createObjectURL(file), downloadUrl: URL.createObjectURL(file), storagePath: null };
      accepted.push(doc);
    } catch (error) { rejected.push(`${file.name} (${error.message})`); }
  }
  if (accepted.length) {
    state.documents = [...accepted, ...state.documents];
    state.statuses[stageId] = getStageStatus(stage);
    showToast(`${accepted.length} archivo(s) agregado(s) al expediente. Seguimiento actualizado.`);
  }
  if (rejected.length) showToast("No se agregaron algunos archivos. Revisa formato, tamaño o permisos.");
  renderModal(); renderBoard(); renderVault();
}

async function removeDocument(documentId) {
  const doc = state.documents.find(item => String(item.id) === String(documentId));
  if (!doc) return;
  if (!window.confirm(`¿Eliminar “${doc.name}” del expediente? Esta acción no se puede deshacer.`)) return;
  try {
    if (state.mode === "account") await deleteDocument(state.user.id, doc);
    else {
      if (doc.url?.startsWith("blob:")) URL.revokeObjectURL(doc.url);
      if (doc.downloadUrl?.startsWith("blob:") && doc.downloadUrl !== doc.url) URL.revokeObjectURL(doc.downloadUrl);
    }
    state.documents = state.documents.filter(item => String(item.id) !== String(documentId));
    const stage = getStage(doc.stageId);
    if (stage) state.statuses[stage.id] = getStageStatus(stage);
    showToast("Documento eliminado del expediente.");
    renderVault(); renderBoard();
    if (state.openStageId === doc.stageId) renderModal();
  } catch (error) {
    showToast(`No se pudo eliminar el documento: ${error.message}`);
  }
}

function previewDocument(documentId) {
  const doc = state.documents.find(item => String(item.id) === String(documentId));
  if (!doc?.url) { showToast("No se pudo generar la vista previa del documento."); return; }
  window.open(doc.url, "_blank", "noopener,noreferrer");
}

/* Bóveda de documentos */
function renderVault() {
  const totalKb = state.documents.reduce((sum, doc) => sum + doc.sizeKb, 0);
  const typeLabels = { preparacion: "Preparación", presentacion: "Comprobante de presentación", resultado: "Resultado del trámite" };
  const groups = DATA.stages.map(stage => {
    const docs = state.documents.filter(doc => doc.stageId === stage.id);
    const rows = docs.length ? docs.map(doc => `<li class="document-row"><span class="file-icon">${icon("file-text")}</span>
      <div class="document-main"><strong title="${escapeHtml(doc.name)}">${escapeHtml(doc.name)}</strong><span>${escapeHtml(typeLabels[doc.documentType] || "Preparación")} · ${doc.sizeKb} KB · ${escapeHtml(doc.uploadedAt)}</span></div>
      <button type="button" class="document-action" data-doc-view="${escapeHtml(doc.id)}" aria-label="Visualizar ${escapeHtml(doc.name)}" ${doc.url ? "" : "disabled"}>${icon("eye")}</button>
      <a class="document-action" href="${doc.downloadUrl || doc.url || "#"}" ${doc.downloadUrl || doc.url ? `download="${escapeHtml(doc.name)}"` : "tabindex=\"-1\""} aria-label="Descargar ${escapeHtml(doc.name)}">${icon("download")}</a>
      <button type="button" class="document-action danger-action" data-doc-delete="${escapeHtml(doc.id)}" aria-label="Eliminar ${escapeHtml(doc.name)}">${icon("trash-2")}</button></li>`).join("")
      : `<p class="muted-copy" style="padding:15px 17px;margin:0">Aún no has incorporado documentos a esta etapa.</p>`;
    return `<article class="panel-card vault-card"><div class="vault-head"><strong>${stage.step.toString().padStart(2, "0")} · ${stage.title}</strong><span>${docs.length} ${docs.length === 1 ? "archivo" : "archivos"}</span></div><ul style="list-style:none;padding:0;margin:0">${rows}</ul></article>`;
  }).filter((_, index) => state.documents.some(doc => doc.stageId === DATA.stages[index].id)).join("");
  const empty = state.documents.length ? "" : `<div class="panel-card vault-empty"><span>${icon("folder-open")}</span><h3>Tu expediente todavía está vacío</h3><p>Los documentos que adjuntes desde las etapas aparecerán aquí, organizados por procedimiento.</p><button type="button" class="btn-outline" data-tab="progreso">Ir a Mi Progreso</button></div>`;
  $("#tab-boveda").innerHTML = `<div class="page-heading"><span class="page-kicker">Expediente digital</span><h2>Bóveda de documentos</h2><p>Este espacio contiene únicamente los archivos que has incorporado a tu expediente.</p></div>
    <div class="notice">${icon("shield-check")}<span><strong>${state.mode === "account" ? "Expediente privado:" : "Expediente temporal:"}</strong> ${state.mode === "account" ? "Tus archivos se almacenan en un espacio privado de tu cuenta." : "Los archivos se conservan durante esta sesión del navegador."} Hay ${state.documents.length} archivos (${totalKb.toLocaleString("es-PE")} KB).</span></div>
    ${empty}<div class="vault-grid">${groups}</div>`;
  refreshIcons();
}

function renderGuides() {
  const items = DATA.officialGuides.map(guide => `<li><a class="panel-card guide-card" href="${guide.href}" target="_blank" rel="noopener noreferrer"><span class="guide-icon">${icon("landmark")}</span><span class="guide-copy"><small>${escapeHtml(guide.entity)}</small><strong>${escapeHtml(guide.label)}</strong><span>${escapeHtml(guide.description)}</span></span>${icon("external-link")}</a></li>`).join("");
  $("#tab-guias").innerHTML = `<div class="page-heading"><span class="page-kicker">Fuentes de consulta</span><h2>Guías oficiales</h2><p>Accesos a portales públicos para verificar información antes de iniciar cada trámite.</p></div>
    <div class="notice">${icon("info")}<span>Los enlaces conducen a sitios externos. Las tasas, plazos y requisitos pueden cambiar; verifica siempre la información publicada por la entidad competente.</span></div>
    <ul class="guide-list" style="list-style:none;padding:0;margin:0">${items}</ul>`;
  refreshIcons();
}

/* Eventos: delegación para mantener los botones funcionales tras volver a renderizar */
function bindEvents() {
  $("#guest-btn").addEventListener("click", () => enterApp("guest"));
  $("#login-form").addEventListener("submit", async event => {
    event.preventDefault();
    const email = $("#email").value.trim(); const password = $("#password").value;
    $("#login-feedback").textContent = "Verificando acceso...";
    try { const result = await signIn(email, password); await enterApp("account", result.user); }
    catch (error) { $("#login-feedback").textContent = authMessage(error); }
  });
  $("#register-btn").addEventListener("click", async () => {
    const email = $("#email").value.trim(); const password = $("#password").value;
    if (!email || password.length < 6) { $("#login-feedback").textContent = "Escribe tu correo y una contraseña de al menos 6 caracteres."; return; }
    $("#login-feedback").textContent = "Creando cuenta...";
    try { const result = await signUp(email, password);
      if (result.session) await enterApp("account", result.user);
      else $("#login-feedback").textContent = "Cuenta creada. Revisa tu correo para confirmar el registro y luego inicia sesión.";
    } catch (error) { $("#login-feedback").textContent = authMessage(error); }
  });
  $("#user-avatar").addEventListener("click", () => toggleProfileMenu());
  $("#mobile-menu-btn").addEventListener("click", () => {
    state.mobileMenuOpen = !state.mobileMenuOpen;
    $("#sidebar").classList.toggle("mobile-open", state.mobileMenuOpen);
  });
  $("#business-setup").addEventListener("submit", saveBusinessProfile);

  document.addEventListener("click", async event => {
    if (!event.target.closest(".profile-menu-wrap")) toggleProfileMenu(false);
    const userAction = event.target.closest("[data-user-action]");
    if (userAction) {
      toggleProfileMenu(false);
      const action = userAction.dataset.userAction;
      if (action === "logout") { await logout(); return; }
      setTab("progreso");
      if (action === "business") {
        state.profileEditMode = Boolean(state.profile.business_profile?.setup_completed);
        state.view = state.figure ? "profile" : "diagnosis";
      }
      if (action === "account") state.view = "account";
      renderProgressTab();
      return;
    }
    const tabButton = event.target.closest("[data-tab]");
    if (tabButton) { setTab(tabButton.dataset.tab); return; }
    const stageButton = event.target.closest("[data-open-stage]");
    if (stageButton) { openModal(stageButton.dataset.openStage); return; }
    const viewDoc = event.target.closest("[data-doc-view]");
    if (viewDoc) { previewDocument(viewDoc.dataset.docView); return; }
    const deleteDoc = event.target.closest("[data-doc-delete]");
    if (deleteDoc) { await removeDocument(deleteDoc.dataset.docDelete); return; }
    if (event.target.closest("#toggle-document-example")) {
      const content = $("#document-example-content");
      const button = $("#toggle-document-example");
      const expanded = button.getAttribute("aria-expanded") === "true";
      content.classList.toggle("hidden", expanded);
      button.setAttribute("aria-expanded", String(!expanded));
      return;
    }
    if (event.target.closest("[data-close-modal]")) { closeModal(); return; }
    const phaseButton = event.target.closest("[data-phase]");
    if (phaseButton) { changePhase(Number(phaseButton.dataset.phase)); return; }
    if (event.target.closest("[data-modal-next]")) { changePhase(Math.min(3, state.modalPhase + 1)); return; }
    if (event.target.closest("[data-modal-back]")) { changePhase(Math.max(1, state.modalPhase - 1)); return; }

    if (event.target.closest("#view-result-btn")) {
      state.figure = recommend(state.answers);
      try { if (state.mode === "account") await persistProfile({ legal_figure: state.figure, diagnostic_answers: state.answers }); }
      catch (error) { showToast(`No se pudo guardar el diagnóstico: ${error.message}`); return; }
      state.view = "result"; renderProgressTab(); return;
    }
    if (event.target.closest("#edit-diagnosis-btn")) { state.view = "diagnosis"; renderProgressTab(); return; }
    if (event.target.closest("#continue-profile-btn")) { state.view = "profile"; state.profileEditMode = false; renderProgressTab(); return; }
    if (event.target.closest("#back-result-btn")) { state.view = "result"; state.profileEditMode = false; renderProgressTab(); return; }
    if (event.target.closest("#cancel-profile-btn")) { state.view = "board"; state.profileEditMode = false; renderProgressTab(); return; }
    if (event.target.closest("#account-back-btn")) {
      state.view = !state.figure ? "diagnosis" : (state.profile.business_profile?.setup_completed ? "board" : "profile");
      renderProgressTab(); return;
    }
    if (event.target.closest("#account-logout-btn")) { await logout(); return; }
    if (event.target.closest("#restart-btn")) {
      state.figure = null; state.answers = {}; state.view = "diagnosis";
      try { if (state.mode === "account") await persistProfile({ legal_figure: null, diagnostic_answers: {} }); }
      catch (error) { showToast(`No se pudo actualizar el diagnóstico: ${error.message}`); return; }
      renderProgressTab(); return;
    }
    if (event.target.closest("#save-stage-btn")) {
      const stageId = state.openStageId;
      if (!stageId) return;
      const checked = state.checklist[stageId] || [];
      const calculatedStatus = getStageStatus(getStage(stageId));
      state.statuses[stageId] = calculatedStatus;
      if (state.mode === "account") {
        try { await saveStageProgress(state.user.id, stageId, calculatedStatus, checked); }
        catch (error) { showToast(`No se pudo guardar: ${error.message}`); return; }
        showToast("Requisitos y avance calculado guardados en tu cuenta.");
      } else showToast("Requisitos y avance calculado guardados en esta sesión demo.");
      renderBoard(); renderVault(); closeModal();
    }
  });

  $("#wizard").addEventListener("change", event => {
    if (event.target.type !== "radio") return;
    state.answers[event.target.name] = event.target.value;
    renderWizard();
    const selected = $(`#wizard input[name="${event.target.name}"][value="${event.target.value}"]`);
    if (selected) selected.focus();
  });
  $("#modal-body").addEventListener("change", event => {
    const stageId = state.openStageId;
    if (!stageId) return;
    if (event.target.matches("[data-req-index]")) {
      const index = Number(event.target.dataset.reqIndex);
      const current = state.checklist[stageId] || [];
      state.checklist[stageId] = current.includes(index) ? current.filter(i => i !== index) : [...current, index];
      renderModal();
      const checkbox = $(`#modal-body [data-req-index="${index}"]`);
      if (checkbox) checkbox.focus();
      return;
    }
    if (event.target.id === "file-input") { handleUpload(event.target.files); return; }
  });
  $("#modal-body").addEventListener("dragover", event => {
    const zone = event.target.closest("#dropzone"); if (!zone) return;
    event.preventDefault(); zone.classList.add("is-dragging");
  });
  $("#modal-body").addEventListener("dragleave", event => {
    const zone = event.target.closest("#dropzone");
    if (zone && !zone.contains(event.relatedTarget)) zone.classList.remove("is-dragging");
  });
  $("#modal-body").addEventListener("drop", event => {
    const zone = event.target.closest("#dropzone"); if (!zone) return;
    event.preventDefault(); zone.classList.remove("is-dragging"); handleUpload(event.dataTransfer.files);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      if (state.openStageId) closeModal();
      else if (state.mobileMenuOpen) { $("#sidebar").classList.remove("mobile-open"); state.mobileMenuOpen = false; }
      else toggleProfileMenu(false);
    }
  });
}

function authMessage(error) {
  const messages = { "Invalid login credentials": "Correo o contraseña incorrectos.", "Email not confirmed": "Confirma tu correo antes de iniciar sesión.", "User already registered": "Este correo ya tiene una cuenta. Inicia sesión." };
  return messages[error.message] || error.message || "No se pudo completar la operación.";
}

async function initialize() {
  bindEvents(); renderNav(); renderProgressTab(); renderVault(); renderGuides(); refreshIcons();
  try {
    const session = await getCurrentSession();
    if (session?.user) await enterApp("account", session.user);
  } catch (error) { $("#login-feedback").textContent = `No se pudo recuperar la sesión: ${error.message}`; }
}
document.addEventListener("DOMContentLoaded", initialize);
