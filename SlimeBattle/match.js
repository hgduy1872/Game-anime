// Cặp đấu mặc định; có thể đổi trực tiếp bằng giao diện.
window.SELECTED_FIGHTERS = window.INITIAL_FIGHTERS;

(() => {
  const button = document.getElementById("btnChangeFighters");
  const dialog = document.getElementById("fighterDialog");
  const form = document.getElementById("fighterForm");
  const left = document.getElementById("fighterLeft");
  const right = document.getElementById("fighterRight");
  const error = document.getElementById("fighterError");
  const cancel = document.getElementById("btnCancelFighters");
  if (![button, dialog, form, left, right, error, cancel].every(Boolean)) return;

  function showError(message = "") {
    error.textContent = message;
    error.hidden = !message;
  }
  const search = document.getElementById("fighterSearch");
  const random = document.getElementById("btnRandomFighters");
  const refresh = document.getElementById("btnRefreshCharacters");
  function refreshOptions(pair = [left.value, right.value]) {
    const query = search.value.trim().toLocaleLowerCase();
    const entries = Object.entries(window.CHARACTER_REGISTRY || {}).filter(([id,d]) => `${id} ${d.name}`.toLocaleLowerCase().includes(query) || pair.includes(id));
    entries.sort((a,b)=>a[1].name.localeCompare(b[1].name));
    for (const select of [left, right]) {
      select.replaceChildren();
      for (const [id, data] of entries) {
        const option = document.createElement("option");
        option.value = id;
        option.textContent = `${data.icon || ""} ${data.name || id} · ${SLIME_ELEMENTS[data.element] || data.element}`.trim();
        select.appendChild(option);
      }
    }
    left.value = pair[0];
    right.value = pair[1];
  }
  window.syncFighterPicker = () => {
    button.disabled = Boolean(window.arena?.isRunning);
    refresh.disabled = button.disabled;
    button.title = button.disabled ? "Hãy tạm dừng hoặc chờ trận đấu kết thúc" : "Chọn hai slime cho trận mới";
  };
  button.addEventListener("click", () => {
    if (window.arena?.isRunning) return;
    search.value = "";
    refreshOptions(window.SELECTED_FIGHTERS);
    showError();
    dialog.showModal();
  });
  search.addEventListener("input", () => refreshOptions());
  random.addEventListener("click", () => {
    const ids = Object.keys(window.CHARACTER_REGISTRY);
    const a = ids.splice(Math.floor(Math.random()*ids.length),1)[0];
    const b = ids[Math.floor(Math.random()*ids.length)];
    search.value = ""; refreshOptions([a,b]); showError();
  });
  refresh.addEventListener("click", () => {
    if (window.arena?.isRunning) return;
    if (window.arena?.elapsedSec > 0 && !window.arena.winner && !confirm("Cập nhật sẽ đặt lại trận đang tạm dừng. Tiếp tục?")) return;
    location.reload();
  });
  cancel.addEventListener("click", () => dialog.close());
  left.addEventListener("change", () => showError());
  right.addEventListener("change", () => showError());
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (window.arena?.isRunning) return showError("Hãy dừng trận đấu trước.");
    const registry = window.CHARACTER_REGISTRY || {};
    if (!registry[left.value] || !registry[right.value]) return showError("Hãy chọn đủ hai slime.");
    if (left.value === right.value) return showError("Phiên bản hiện tại chưa hỗ trợ hai slime giống nhau.");
    window.SELECTED_FIGHTERS = [left.value, right.value];
    try { sessionStorage.setItem("slimePair", JSON.stringify(window.SELECTED_FIGHTERS)); } catch {}
    // Dùng chính quy trình reset hiện có để xóa đạn, phân thân và kết quả cũ.
    document.getElementById("btnReset").click();
    dialog.close();
  });
})();
