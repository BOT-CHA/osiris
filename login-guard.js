const loginForm = document.querySelector("#login-form");
const loginError = document.querySelector("#auth-error");

if (loginForm && loginError) {
  loginForm.addEventListener("submit", (event) => {
    if (window.loginHandlerReady) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    loginError.textContent = "Le module de connexion ne s’est pas chargé. Rechargez la page et réessayez.";
    loginError.hidden = false;
  }, true);
}
