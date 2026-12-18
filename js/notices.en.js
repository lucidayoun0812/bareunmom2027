/* =========================================================
   Notices data (English)
   - Add new notices at the top. (They are sorted by date automatically.)
   - category: "휴진" | "진료시간" | "안내"  (keep these Korean keys; the script translates the label)
   - pinned: true keeps the notice at the top of the list.
   - body: one paragraph per line. Lines starting with "- " are shown as a list.
   - Once the admin page (/admin) is ready, notices will be loaded from the DB instead of this file.
   ========================================================= */
window.NOTICES = [
  {
    id: "2026-holidays",
    date: "2026-12-18",
    category: "휴진",
    pinned: true,
    title: "Holiday closures (Dec 25 Christmas Day, Jan 1 New Year's Day)",
    body: [
      "Here is our schedule for the year-end and New Year holidays.",
      "- Friday, December 25 (Christmas Day): Closed",
      "- Friday, January 1 (New Year's Day): Closed",
      "- Saturday, December 26: Open as usual (09:00 – 13:00, last check-in 12:30)",
      "Please keep this in mind when planning your visit. We wish you good health in the new year.",
    ],
  },
  {
    id: "online-reservation",
    date: "2026-12-18",
    category: "안내",
    title: "Online booking is now available on our website",
    body: [
      "You can now choose your preferred date and time on our website and send an appointment request.",
      "Once we receive your request, the clinic will review it and contact you to confirm your appointment.",
      "If it is urgent, please call us at 043-238-3328 (+82-43-238-3328).",
    ],
    link: { href: "reserve.html", label: "Book online" },
  },
  {
    id: "hours",
    date: "2026-12-01",
    category: "진료시간",
    pinned: true,
    title: "Clinic hours",
    body: [
      "- Weekdays (Mon – Fri): 09:00 – 18:30 (last check-in 18:00)",
      "- Lunch break: 12:30 – 14:00",
      "- Saturday: 09:00 – 13:00 (last check-in 12:30)",
      "- Sunday: Closed",
      "Whether we are open on public holidays will be announced separately in our notices.",
    ],
    link: { href: "index.html#visit", label: "Get directions" },
  },
  {
    id: "relocation",
    date: "2025-01-01",
    category: "안내",
    title: "We have expanded and moved to Terminal Tower 4F",
    body: [
      "Bareunmom Korean Medicine Clinic, which first opened in Gagyeong-dong in 2013, has expanded and moved to the 4th floor of Terminal Tower, right next to Cheongju Intercity Bus Terminal.",
      "We look forward to caring for you in our larger, more comfortable space.",
      "- Address: 4F, 18 Pungsan-ro, Heungdeok-gu, Cheongju-si, Chungcheongbuk-do",
      "- Phone: 043-238-3328 (unchanged)",
    ],
    link: { href: "index.html#visit", label: "Get directions" },
  },
];
