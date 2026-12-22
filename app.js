// Select the login form
const loginForm = document.getElementById("loginForm");

// Show the selected login form
function showLogin(role) {
  loginForm.hidden = false;

  document.getElementById("role").value = role;

  document.getElementById("loginTitle").textContent =
    role === "BOSS" ? "Gabriel Login" : "Diamond Login";

  document.getElementById("loginMessage").textContent = "";

  document.getElementById("username").value = "";
  document.getElementById("password").value = "";

  loginForm.scrollIntoView({
    behavior: "smooth",
    block: "center",
  });
}

// Handle login submission
loginForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value;
  const role = document.getElementById("role").value;

  const message = document.getElementById("loginMessage");

  message.textContent = "Connecting to server...";
  message.style.color = "#555555";

  try {
    const response = await fetch("/api/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        username,
        password,
        role,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Login failed.");
    }

    message.textContent = "Login successful!";
    message.style.color = "green";

    window.location.href = "/dashboard.html";
  } catch (error) {
    message.textContent = error.message;
    message.style.color = "red";
  }
});
