export {};

const logoutButton = document.querySelector<HTMLButtonElement>("#admin-logout");

logoutButton?.addEventListener("click", async () => {
  logoutButton.disabled = true;
  try {
    const response = await fetch("/api/auth/sign-out", {
      method: "POST",
      credentials: "same-origin",
    });

    if (!response.ok) throw new Error("Logout request failed.");
    window.location.assign("/admin/login");
  } catch {
    logoutButton.disabled = false;
    window.alert("Tidak dapat keluar. Coba kembali.");
  }
});
