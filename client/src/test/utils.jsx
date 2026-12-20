import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../context/AuthContext";
import { ThemeProvider } from "../context/ThemeContext";
import { setToken } from "../services/tokenStorage";
import { makeUser } from "./fixtures";

// Renders a screen inside a router, the theme and the login context
export function renderWithProviders(ui, { route = "/" } = {}) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <ThemeProvider>
        <AuthProvider>{ui}</AuthProvider>
      </ThemeProvider>
    </MemoryRouter>
  );
}

// Makes the app think a user is logged in.
// "getCurrentUser" must be the mocked function from authService.
export function signIn(getCurrentUser, user = makeUser()) {
  setToken("test-token");
  getCurrentUser.mockResolvedValue({ user });
  return user;
}

// Reads the number shown on a statistics card
// Reads the number shown on a statistics card.
// The same word can also appear elsewhere on a page (a filter, a chart label),
// so we only look at the labels of the statistics cards.
export function statValue(screen, label) {
  const labelElement = screen
    .getAllByText(label)
    .find((element) => element.classList.contains("stat-label"));

  if (!labelElement) {
    throw new Error(`There is no statistics card called "${label}"`);
  }

  return labelElement.closest(".stat-card").querySelector(".stat-value").textContent;
}