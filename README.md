# church.laochristian.org

Public website of the Lao Holland Seventh-day Adventist Church (Holland, Michigan): Lao first, English second.
Static site on GitHub Pages; shares the "Quiet Lao Modernism" design and artwork of laochristian.org.

- `index.html` home: worship times, livestream, events, visit, ministries, contact, giving
- `privacy.html`, `terms.html` also serve as the privacy policy and terms for the church media tools
  (YouTube Data API / Meta Graph API app "Lao Holland Livestream PC")
- Language: paired `<span lang="lo">` / `<span lang="en">` inside `.t` blocks; headings with class `bi` show both
- Dated items: `data-until="YYYY-MM-DD"` hides a card after that day
- Fonts self-hosted (Noto subsets), no cookies, analytics or third-party requests

Later: member area (Facebook login) for preaching schedule, uploads and announcements, which needs a backend.
