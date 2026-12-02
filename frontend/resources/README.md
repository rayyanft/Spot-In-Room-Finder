# Native App Icon & Splash Placeholders

The SVG files in this folder (`icon.svg` and `splash.svg`) are **placeholder assets** derived from the existing Spot-In `S` lettermark and brand colors (`#2563eb` / `#1d4ed8`) in `Sidebar.jsx` and `SignInLogin.jsx`.

When final brand artwork is ready, replace `icon.svg` (1024x1024) and `splash.svg` (2732x2732) and regenerate native platform densities using `@capacitor/assets`:

```bash
npx @capacitor/assets generate --iconBackgroundColor "#2563eb" --splashBackgroundColor "#1d4ed8"
```
