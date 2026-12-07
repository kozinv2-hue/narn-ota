const state = {
  channel: "stable",
  manifest: null,
};

const $ = (id) => document.getElementById(id);

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КиБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МиБ`;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function shortSha(value) {
  if (!value) return "—";
  return value.length > 20 ? `${value.slice(0, 12)}…${value.slice(-8)}` : value;
}

function setState(text, kind) {
  const node = $("manifest-state");
  node.textContent = text;
  node.className = "manifest-state";
  if (kind) node.classList.add(kind);
}

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = value;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

function card(target, release, channel) {
  const title = target === "plc1" ? "PLC1" : "PLC2";
  const subtitle =
    target === "plc1"
      ? "Исполнительный контроллер"
      : "Wi-Fi, HTTP и OTA-шлюз";
  const fileName = release.file?.split("/").pop() || "образ не опубликован";
  const downloadUrl = release.file
    ? new URL(release.file, new URL("./", window.location.href)).href
    : null;

  const article = document.createElement("article");
  article.className = "card";
  article.innerHTML = `
    <div class="card-head">
      <div>
        <div class="card-title">${title} <span class="pill">${release.version || "—"}</span></div>
        <div class="muted small">${subtitle}</div>
      </div>
      <div class="muted small">${fileName}</div>
    </div>
    <div class="sha-row">
      <div class="sha" title="${release.sha256 || ""}">${shortSha(release.sha256)}</div>
      <button class="copy" type="button">Копировать</button>
    </div>
    <div class="muted small">
      ${formatBytes(release.size)} · min link protocol ${release.min_link_protocol ?? "—"}
      ${release.mandatory ? " · обязательное" : ""}
    </div>
    <div class="notes">${release.notes || "Без описания."}</div>
    <a class="download ${downloadUrl ? "" : "disabled"}" href="${downloadUrl || "#"}" ${downloadUrl ? "download" : "aria-disabled=\"true\""}>
      Скачать ${title}
    </a>
  `;

  article.querySelector(".copy").addEventListener("click", async (event) => {
    const ok = await copyText(release.sha256 || "");
    event.target.textContent = ok ? "Скопировано" : "Ошибка";
    setTimeout(() => {
      event.target.textContent = "Копировать";
    }, 1400);
  });

  return article;
}

function render(manifest, channel, signed) {
  const grid = $("release-grid");
  grid.innerHTML = "";
  state.manifest = manifest;
  $("channel-name").textContent = channel;
  $("generated-at").textContent = manifest.generated_at
    ? `сформирован ${formatDate(manifest.generated_at)}`
    : "дата не указана";
  $("footer-version").textContent = `манифест ${channel}`;

  const releases = manifest.releases || {};
  const targets = ["plc1", "plc2"].filter((target) => releases[target]);
  if (targets.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "В manifest нет релизов.";
    grid.appendChild(empty);
    $("release-hint").hidden = true;
    return;
  }

  targets.forEach((target) => {
    grid.appendChild(card(target, releases[target], channel));
  });

  const hint = $("release-hint");
  hint.hidden = false;
  hint.textContent = signed
    ? "Manifest подписан: ECDSA P-256, отдельный файл .sig."
    : "Подпись manifest не найдена: файл .sig отсутствует.";
}

async function load(channel) {
  state.channel = channel;
  setState("Загрузка manifest…");
  $("release-grid").innerHTML = "";
  try {
    const response = await fetch(`manifest-${channel}.json`, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`manifest-${channel}.json: HTTP ${response.status}`);
    }
    const manifest = await response.json();
    const signatureResponse = await fetch(`manifest-${channel}.json.sig`, {
      method: "HEAD",
      cache: "no-store",
    });
    render(manifest, channel, signatureResponse.ok);
    setState(`Канал ${channel}: релиз получен.`, "ok");
  } catch (error) {
    setState(`Не удалось загрузить manifest: ${error.message}`, "error");
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.innerHTML =
      "Манифест не опубликован.<br>Запустите <code>.\\tools\\ota\\publish_local.ps1</code>.";
    $("release-grid").appendChild(empty);
    $("release-hint").hidden = true;
  }
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((item) => {
      item.classList.toggle("active", item === tab);
      item.setAttribute("aria-selected", item === tab ? "true" : "false");
    });
    load(tab.dataset.channel);
  });
});

$("reload").addEventListener("click", () => load(state.channel));

load(state.channel);
