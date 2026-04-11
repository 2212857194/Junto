// Simple admin helper for creating sign mappings
export async function listSigns(roomId = null) {
  const q = roomId ? `/api/v1/ai/signs/${roomId}` : `/api/v1/ai/signs`;
  const res = await fetch(q);
  return res.ok ? res.json() : { success: false };
}

export async function createSign(payload) {
  const res = await fetch(`/api/v1/ai/signs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.ok ? res.json() : { success: false };
}

export async function deleteSign(id) {
  const res = await fetch(`/api/v1/ai/signs/${id}`, { method: "DELETE" });
  return res.ok ? res.json() : { success: false };
}

// Minimal UI helper — constructs a simple form and list inside a container element
export function mountAdminUI(container) {
  if (!container) return;
  container.innerHTML = `
    <div class="signs-admin">
      <h3>Sign mappings</h3>
      <form id="sign-add-form">
        <input name="room_id" placeholder="Room ID (optional)" />
        <input name="sign_label" placeholder="Label (e.g. hello_ar)" required />
        <input name="dialect" placeholder="Dialect (e.g. gulf)" />
        <textarea name="landmarks" placeholder='Landmarks JSON (array of {x,y,z})'></textarea>
        <button type="submit">Create</button>
      </form>
      <div id="signs-list"></div>
    </div>
  `;

  const form = container.querySelector("#sign-add-form");
  const list = container.querySelector("#signs-list");

  async function refresh() {
    const data = await listSigns();
    list.innerHTML = `<pre>${JSON.stringify(data.signs || [], null, 2)}</pre>`;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const formData = new FormData(form);
    const payload = {
      room_id: formData.get("room_id") || null,
      sign_label: formData.get("sign_label"),
      dialect: formData.get("dialect") || null,
      landmarks: (() => {
        try {
          const v = formData.get("landmarks");
          return v ? JSON.parse(v) : null;
        } catch (e) {
          return null;
        }
      })(),
    };

    await createSign(payload);
    form.reset();
    await refresh();
  });

  refresh();
}
