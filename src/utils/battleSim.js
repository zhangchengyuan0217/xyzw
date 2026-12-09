export function isBattleSimMessage(data) {
  return !!data && data.__sim === true && typeof data.type === "string";
}

export function postBattleSim(targetWindow, payload) {
  if (!targetWindow) return;
  targetWindow.postMessage({ __simcmd: true, ...payload }, window.location.origin);
}

export function injectBattleSim(frameWindow, onReady) {
  const documentRef = frameWindow?.document;
  if (!documentRef) return;
  if (frameWindow.__battleSim) {
    onReady?.();
    return;
  }
  if (documentRef.getElementById("battle-sim-script")) return;
  if (documentRef.querySelector('script[src*="battle-sim.js"]')) {
    onReady?.();
    return;
  }

  const script = documentRef.createElement("script");
  script.id = "battle-sim-script";
  script.src = `${import.meta.env.BASE_URL}game/battle-sim.js?v=16`;
  script.charset = "utf-8";
  script.onload = () => onReady?.();
  documentRef.head.appendChild(script);
}
