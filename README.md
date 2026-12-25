# Gym system demo

A clickable demo of a management system for small, single-location gyms: Today dashboard, members, QR check-in, payments and renewals, dues, expenses, cash closing, reports and settings.

All data is invented and stays in the visitor's browser. There is no database or login yet, so don't enter real members.

## Run it
    python -m http.server 4173

Then open http://localhost:4173.

## Change it for a gym
- `gyms.js`: name, plans, prices, rules and messages
- `themes.css`: colours and fonts

QR code libraries in `vendor/`: qrcode-generator (MIT) and jsQR (Apache 2.0).
