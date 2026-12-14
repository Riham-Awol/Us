<div align="center">

# Us 💕

**A cozy private home base for long-distance couples: notes, plans, bucket list, virtual dates and memories.**

[![Live Demo](https://img.shields.io/badge/Live_Demo-Visit_Site-2ea44f?style=for-the-badge&logo=googlechrome&logoColor=white)](https://us-ten-delta.vercel.app)

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white) ![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white) ![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=white) ![Vercel](https://img.shields.io/badge/Vercel-000000?style=flat-square&logo=vercel&logoColor=white)

🔗 **Live:** [us-ten-delta.vercel.app](https://us-ten-delta.vercel.app)

</div>

---
A cozy, private little home base for two people living apart. No accounts, no server —
just open `index.html` in a browser (or host the folder on GitHub Pages / Netlify).

## Features

- **Note of the day** – one shared note at the top of the home page that either of you can write or edit each day, with earlier notes kept below.
- **How we're doing** – each person's current feeling, local time and weather side by side, with the distance between you in the middle.
- **Thinking of you button** – one tap sends floating hearts and a "thinking of you" alert to your partner's screen.
- **Under the same moon** – tonight's moon phase and how long until the next full moon.
- **The distance, for fun** – flight time, driving and walking days, share of the Earth's circumference and more.
- **Weather** – live from Open-Meteo where the page is allowed to reach it (e.g. GitHub Pages); on the hosted claude.ai page, outside requests are blocked, so each of you taps your weather in the check-in.
- **Works on phones** – single-column layout, scrollable tabs and large tap targets.
- **Two clocks side by side** – see what time it is for each of you, whether it's morning or night, and who's probably asleep.
- **Best times to talk** – set each person's waking hours and it finds when you're both awake, shown in both time zones.
- **Countdown to the next visit** – a live timer plus a progress bar from your last visit; shows "Together now" during a visit.
- **Shared plans & calendar** – visits, calls and virtual dates. Enter times in your own time zone; everyone sees them in theirs.
- **Our numbers** – days together, distance between your cities, upcoming visits and days to your anniversary.
- **Daily check-in** – a mood emoji and a short note each, so you know how the other is doing.
- **Love notes & "open when…" letters** – leave notes, or seal letters to be opened when needed ("…you can't sleep").
- **Bucket list** – for the next visit, online together, and someday.
- **Virtual date ideas** – a generator by mood (cozy, playful, deep talk, creative, food) that can go straight onto the calendar, plus a shared question of the day.
- **Memories timeline** – photos and moments, auto-resized to save space.

## Signing in

On the shared claude.ai page you're already signed in with your Claude account, so there's no
separate password. The first time you open it, a short **Join** screen asks for your name, city,
time zone and usual waking hours, and links them to your account. The first two people to join
are the couple. Anyone else who opens the page can look but can't add anything.

After joining you only get your own inputs: your check-in, your own details in Settings, and
notes and daily notes signed as you. Your partner's feeling, weather and details show on your
page but can't be edited by you. The database rules enforce this too: `members/<id>`,
`mood/<id>` and `pings/<id>` can only be written by that person (and the page owner).

## Where the data is saved

**Shared database (recommended).** The site is published as a Claude artifact with a built-in
database, so everything you add shows up live on your partner's device. Photos go to the
artifact's file storage. Invite your partner from **Share** by email as an **Editor** (people
outside your organization who are only Viewers or Contributors can look but not save).

Database layout: `plans/<id>`, `notes/<id>`, `bucket/<id>`, `memories/<id>`, `daily/<YYYY-MM-DD>`,
`us/settings` (the date you got together), and per person `members/<id>`, `mood/<id>`,
`pings/<id>`.

The first time a browser connects to the shared database, anything it already had saved
locally is moved up automatically (only if the database is still empty).

**Standalone.** Opened directly (from a file, GitHub Pages, etc.) there's no sign-in: Settings
has "About you" and "Your partner", and the site saves to the browser's `localStorage` instead, and you can swap backups with **Settings → Export / Import**
(imports merge, and deletes carry over).

## Files

- `index.html` – the page
- `styles.css` – the styling
- `app.js` – all the features

---

## 👩‍💻 Author

**Riham Awol**: Full-Stack Developer

[![GitHub](https://img.shields.io/badge/GitHub-Riham--Awol-181717?style=flat-square&logo=github)](https://github.com/Riham-Awol) [![Portfolio](https://img.shields.io/badge/Portfolio-Visit-E11D48?style=flat-square&logo=googlechrome&logoColor=white)](https://portfolio-psi-five-pybfliaesh.vercel.app)
