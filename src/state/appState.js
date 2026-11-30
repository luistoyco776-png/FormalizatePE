import { DATA } from "../data/appData.js";

export const createInitialState = () => ({
  activeTab: "progreso", view: "diagnosis", answers: {}, figure: null, profileEditMode: false,
  statuses: Object.fromEntries(DATA.stages.map(stage => [stage.id, stage.initialStatus])),
  documents: [], checklist: {}, openStageId: null, modalPhase: 1,
  lastFocused: null, mobileMenuOpen: false, mode: "guest", user: null,
  profile: { nombre_mype: "", legal_figure: null, diagnostic_answers: {}, business_profile: {} }
});

export const state = createInitialState();

export function resetState(mode = "guest", user = null) {
  const fresh = createInitialState();
  Object.assign(state, fresh, { mode, user });
  if (mode === "guest") {
    // Se conserva el avance inicial demostrativo de v3.2, pero la bóveda
    // comienza vacía y no contiene documentos ficticios.
    state.checklist = { "reserva-nombre": [0, 1], "ruc-clave-sol": [0, 1, 2] };
  }
  return state;
}
