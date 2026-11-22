
const container = document.getElementById("container");

const registerBtn = document.getElementById("register");
const loginBtn = document.getElementById("login");

const signupForm = document.getElementById("signupForm");
const loginForm = document.getElementById("loginForm");

// SWITCH TO SIGNUP
registerBtn.addEventListener("click", () => {
    container.classList.add("active");
});

// SWITCH TO LOGIN
loginBtn.addEventListener("click", () => {
    container.classList.remove("active");
});

// SIGNUP
signupForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const username = document.getElementById("username").value.trim();
    const email = document.getElementById("signupEmail").value.trim().toLowerCase();
    const password = document.getElementById("signupPassword").value;

    try {
        const response = await fetch("/api/auth/register", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            credentials: "same-origin",
            body: JSON.stringify({
                username,
                email,
                password
            })
        });

        const result = await response.json();

        if (!response.ok) {
            alert(result.message || "Registration failed");
            return;
        }

        sessionStorage.setItem("pendingEmail", email);

        window.location.href = "/verify-otp.html";

    } catch (error) {
        console.error("Signup error:", error);
        alert("Unable to connect to server.");
    }
});

// LOGIN
loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const email = document.getElementById("loginEmail").value.trim().toLowerCase();
    const password = document.getElementById("loginPassword").value;

    try {
        const response = await fetch("/api/auth/login", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            credentials: "same-origin",
            body: JSON.stringify({
                email,
                password
            })
        });

        const result = await response.json();

        if (!response.ok) {
            alert(result.message || "Login failed");
            return;
        }

        window.location.href = "/dashboard.html";

    } catch (error) {
        console.error("Login error:", error);
        alert("Unable to connect to server.");
    }
});
