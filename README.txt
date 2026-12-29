==============================================================================
GODERICH CHESS CLUB - WEBSITE HANDBOOK
goderichchessclub.com
==============================================================================

Repository:    https://github.com/Ricool8888/goderichchessclub.github.io
Live site:     https://goderichchessclub.com   (custom domain - see CNAME)
Who this is for: the club exec / site administrators

-------------------------------------------------------------------------------
WHAT THIS SITE IS
-------------------------------------------------------------------------------

A set of plain HTML pages, one stylesheet (assets/style.css) and a handful of
small JavaScript files. There is no database, no login and no server-side
code. A page either holds its text in the HTML file itself, or builds a list
(events, posts, tournaments, photos) from a JSON file in assets/.

GitHub Pages builds this site from the "main" branch itself, so every file
committed to the repository is a public URL - including README.txt, partials/
and scripts/. Nothing goes in the repository that members should not be able to
read. scripts/build-site.mjs still builds dist/ and the deploy workflow uploads
it; that is what the site would serve once the repository's Pages setting is
switched to "GitHub Actions". Until then, committing a file is what publishes
it. Anything merged or pushed to the "main" branch is live about a minute
later. There is no staging area, so treat every push to main as publishing.

Because of that, "editing the site" is always one of three things:

      - editing a page's own HTML          (*.html in the repo root)
      - editing a data file                (assets/*.json)
      - editing the shared header/footer   (partials/*.html)

Everything else in this handbook is detail on those three things.

-------------------------------------------------------------------------------
CONTENTS
-------------------------------------------------------------------------------

      1.  Quick map - where everything lives
      2.  How each page works
      3.  What you edit by hand on a page
      4.  Data files - events, posts, photos, tournaments, banners
      5.  Shared header, footer and scripts
      6.  Automatic steps that run on every push
      7.  Error pages (400, 403, 404, 500, 503)
      8.  Files you rarely see (sitemap, robots, CNAME, and friends)
      9.  Facts that live in more than one place - keep them in sync
      10. Protected wording - do not reword
      11. Common tasks, step by step
      12. Troubleshooting


==============================================================================
1. QUICK MAP
==============================================================================

PAGES (one .html file per page, all in the repo root)

      index.html             Home
      about.html             About Us
      posts-and-news.html    Blog / news posts
      events-calendar.html   Calendar of meetings, events and closures
      tournaments.html       Tournament listings + first-timer guide
      sponsors.html          Sponsors and community supporters
      merch.html             Club merchandise + refund policy
      gallery.html           Photo gallery
      faq.html               Frequently asked questions
      books-for-sale.html    Book price list
      privacy.html           Privacy policy
      accessibility.html     Accessibility statement
      400.html 403.html 404.html 500.html 503.html    Error pages

DATA (the files you edit to change what the site shows)

      assets/banner.json          announcement banners (home + error pages)
      assets/events.json          calendar events that are not tournaments
      assets/meetings.json        the weekly Tuesday/Friday meetings
      assets/closures.json        dates the club is closed
      assets/posts.json           blog posts
      assets/tournaments.json     tournaments (upcoming and completed)
      assets/gallery.json         photo sections, credits and captions
      assets/last-updated.json    GENERATED - run the script, never by hand
      assets/search-index.json    GENERATED - the offline site search index
                                  (node scripts/generate-search-index.mjs)

SHARED

      partials/header.html        the menu bar, identical on every page
      partials/footer.html        the footer, identical on every page
      assets/style.css            all styling
      assets/nav.js               mobile menu open/close behaviour, drag-to-close
                                  and desktop highlight pill
      assets/press.js             pressed state and spring squeeze for buttons
      assets/live-search.js       live results above every search bar (below
                                  only when there is no room above), plus the
                                  clear "x" button and its dissolve effect
      assets/back-to-top.js       the floating Back to top button with a
                                  reading progress ring
      assets/magnetic.js          magnetic buttons (lean toward the pointer)
      assets/copy.js              copy buttons, Copy address buttons, pill-style
                                  Copy link buttons and the bottom-corner toast
      assets/action-feedback.js   checkmark feedback for calendar / email actions
      assets/shortcuts.js         the Search & shortcuts palette: site search
                                  plus quick shortcuts, with / to focus a page
                                  search box (or open the palette) and Escape
                                  to clear or close
      assets/spotlight.js         card border glow that follows the pointer
      assets/home-tabs.js         Home page New to the Club? / Parents & Youth
                                  tabs
      assets/odometers.js         the four number odometers on the About page
      assets/timeline.js          opens the Club History detail window on the
                                  About page
      assets/preferences.js       Larger text, Reduce motion and Clear saved
                                  settings, saved in the browser; loaded in every
                                  page's <head>
      assets/theme.js             Auto / Light / Dark theme switch
      assets/share.js             share button in the social row and on an open
                                  blog post, with a phone bottom sheet
      assets/read-aloud.js        Listen / Stop, Pause / Resume, Slow / Normal /
                                  Fast speed controls and a local Voice list on
                                  Posts / News, FAQ and the guides, using a
                                  local voice from the browser and highlighting
                                  the sentence being read
      assets/read-along.js        Adds the Listen controls to the home page guides,
                                  first-tournament guide and About page
      assets/tournament-checklist.js
                                  Adds the saved checklist at the top of the Your
                                  First Tournament guide
      assets/image-protection.js  blocks right-click Save image as, phone
                                  long-press image menus, dragging and
                                  selecting of site images (loaded from footer)
      assets/external-links.js    new-tab arrow and screen-reader note on
                                  external links (loaded from the footer)
      assets/offline.js           registers the offline cache and shows the
                                  offline badge (loaded from the footer)
      assets/filter-sheet.js      draggable phone filter / sort bottom sheet
                                  used by Posts / News and Books for sale
      assets/print.js             Print buttons and printed page address on the
                                  home guides, Events Calendar, Tournaments,
                                  Books and Posts / News
      assets/merch.js             merch photo viewer on merch.html
      assets/last-updated.js      footer date + copyright year
      assets/puzzle-loader.js     starts the puzzle when it is nearly on screen
      assets/puzzle.js            the puzzle board and its keyboard move controls
      assets/live-eval.js         the optional engine evaluation bar
      assets/live-game.js         the Live Games panel (Lichess TV)
      assets/map-facade.js        the "Show map" buttons on the home page
      assets/ics.js               builds the .ics files behind "add to calendar"
      assets/calendar.js          draws the Events Calendar page, its Month / List
                                  thumb, its month jump and shareable view links,
                                  its keyboard navigation and the phone day panel
                                  drag
      assets/vendor/              the two chess libraries the puzzle board uses
      sw.js                       the offline cache service worker; saves every
                                  page of the site; its version is stamped by
                                  scripts/stamp-sw.mjs

BUILD / DEPLOY

      .github/workflows/static.yml    the GitHub Actions deploy
      scripts/*.mjs                   the small Node scripts it runs
      scripts/submit-indexnow.mjs     sends page URLs to IndexNow (section 8)
      .cspell.json                    words the spelling check allows
      sitemap.xml, robots.txt, CNAME, .nojekyll
      5eec76804b114ae59a17cb3ec1e8dbb8.txt
                                      the IndexNow key file at the site root

FOLDERS OF IMAGES

      assets/logos/       club logos, favicons, app icons
      assets/sponsors/    sponsor logos
      assets/merch/       merch photos
      assets/books/images/  book cover images
      assets/tournaments/ logos used on the tournaments page
      assets/icons/       social media icons
      assets/gallery/     gallery photos (originals, kept as the archive)
      assets/gallery/thumbs/  generated WebP copies the grid and lightbox show
      assets/downloads/   the printable scoresheet PDF


==============================================================================
2. HOW EACH PAGE WORKS
==============================================================================

index.html - Home
      Hero heading and intro, the two meeting cards (Goderich Library on
      Tuesdays, Goderich Legion on Fridays), the tabbed welcome panel, the
      club rules list, "Puzzle of the Day" and "Live Games", then the social
      row.

      - The banner strip at the top comes from assets/banner.json (section 4).
      - The welcome panel has two tabs: New to the Club? and Parents & Youth,
        switched by assets/home-tabs.js with the same sliding gold thumb as
        the tournament tabs. The script keeps the open tab in the page address
        as ?tab=parents (New to the Club? removes the parameter); old
        #new-to-the-club and #parents-and-youth links open their guide and are
        tidied to the query form. Arrow keys, Home and End move between the
        tabs. Without the script both panels stay readable, one after the
        other. The guides are written in index.html.
        The New to the Club? guide's "Your First Tournament Guide" button
        opens tournaments?tab=first and its "Read the FAQ" button opens faq.
        The Parents & Youth guide covers ages, staying or drop-off, meeting
        nights and what to bring; its "Read the FAQ" button opens faq and its
        "Email the Club" button opens a ready email. Both guides repeat the
        meeting nights, times and venues - update them with the hero wording
        when they change (section 9).
        Each guide also has a Print this guide button; it prints only the open
        guide, with the page address at the end (assets/print.js).
      - Each guide has Listen controls under its intro. They read the guide
        with a local voice from the browser (assets/read-along.js with
        assets/read-aloud.js). While reading, Pause gives a Resume button, and
        Slow, Normal and Fast choices set the speed; both the speed and the
        voice choice are saved in the browser. Where the device has more than
        one local voice for the page language, a Voice list lets the visitor
        choose one, and the sentence being read is highlighted where the
        browser supports it.
        Reading stops if another tab opens, another item starts, or the
        visitor presses Escape.
      - The Parents & Youth guide invites parents to stay, watch or play,
        says staying with a young child can help them settle in, and asks
        families planning an older youth drop-off to email the club first so
        they know what to expect. These are helpful suggestions, not a formal
        supervision rule; check with the exec before publishing a rule.
      - The mailing list card now lives in the first column of the shared
        footer (section 5), so it appears on every page. It embeds a Google
        Form (forms.gle). Signups are collected by Google, not by the site, so
        the member list lives in the Google account that owns the form. The
        "here" link opens the form in a new tab and gets the shared outward
        arrow. Its wording is protected (section 10).
      - Puzzle of the Day loads the public Lichess puzzle API and is played on
        chessground; Live Games embeds Lichess TV with a Stockfish evaluation
        bar. Both need an internet connection. The board libraries and their
        stylesheets now ship with the site (assets/vendor/), so the puzzle no
        longer depends on a third-party CDN; if Lichess itself cannot be
        reached, the puzzle says so and offers a link rather than sitting on
        "Loading". Live Games and the evaluation bar are the only parts that
        still fetch from outside (Lichess and cdnjs), and both wait for a
        click before they do. When the puzzle loads, its "View on Lichess"
        link opens the puzzle in a new tab and gets the shared outward arrow.
      - Only the perimeter squares show coordinates: files a-h in the
        bottom-left corner of the bottom row, and rank numbers in the top-right
        corner of the right-hand file. The corner square shows only its file
        letter (for example h on h1), so no square has both a letter and a
        number (the corner rank number is left out). The labels follow the
        board orientation, stay inside their squares on desktop and phones,
        sit above the pieces and a dragged piece, and stay under the promotion
        picker, so a piece can never hide a label.
      - When a pawn reaches the last rank the puzzle asks which piece it
        becomes - queen, rook, bishop or knight - before the move is played,
        so an underpromotion can be tried. Cancel or Escape puts the pawn
        back and asks for a move again.
      - The puzzle marks where a move started and ended, and flashes a short
        green or red cue on those squares after a move. The picked-up piece
        lifts with a soft shadow while dragged. The evaluation bar glides to
        its new level. The extra motion is off for reduced-motion visitors.
      - A Move with your keyboard panel sits below the board. It has two
        labeled lists (Piece and To square) with a Move piece button, and a
        labeled text box for a typed move such as "e2 to e4" (also "e2e4",
        "e2-e4", or a promotion such as "e7e8q") with a Play move button.
        The lists are built from the legal moves in the current position. They
        are disabled while the opponent replies, a wrong move is rolled back,
        a promotion is chosen, or the solution is shown. Its own status line
        announces the selected piece and squares, and explains an illegal
        move or typing mistake. A promotion opens the same Queen / Rook /
        Bishop / Knight picker, and Escape cancels it. Focus returns to the
        move form after the picker closes, an opponent reply or a wrong-move
        rollback, and moves to Retry after solving. Hint also names the piece
        and square in its status message.
      - A Sound button in the puzzle controls turns on soft generated tones
        for moves, captures and solving, paired with a short phone vibration.
        It starts Off on every visit, the choice is not saved, and pressing it
        again mutes the tones and vibration. No audio files are downloaded;
        the tones are made in the browser with the Web Audio API. Vibration is
        skipped for reduced-motion visitors. There is no board flip control.
      - A small streak line in the puzzle's rating row shows how many daily
        puzzles the visitor has solved in a row ("Puzzle streak: 3 days").
        It is saved only in the visitor's browser (localStorage key
        gcc-puzzle-streak) as the last solved local date, the Lichess puzzle
        id and the count; no account or server is involved. A puzzle solved
        the next day, or a new daily puzzle later the same local day, adds
        one; a missed day starts again at 1. Pressing Solution does not count;
        Retry lets the visitor solve it themselves. If storage is blocked the
        streak still shows for the current visit. The privacy policy lists
        this key, and Clear saved settings in the footer removes it.
      - The page <head> carries three structured-data blocks: a
        "SportsActivityLocation" one (hand-written - its address and venue
        list have to be updated by hand, section 9), an "Organization" one
        (also hand-written), and a recurring-meeting one built from
        assets/meetings.json on every deploy, so the Tuesday and Friday nights
        Google reads cannot drift from the calendar.
      - The page <head> also carries the social preview tags. They are
        generated, not hand-written: og:title, og:description and og:url come
        from the page's own <title>, description and canonical link (section
        5).

about.html - About Us
      Four number odometers ("Club by the Numbers"), What We Offer, Mandate,
      Vision Statement, one profile card per board member (President,
      Vice-President, Treasurer), and a Club History timeline after the
      Treasurer card. Profiles are ordinary HTML: name, role and a short
      paragraph. The page heading reads "About the Goderich Chess Club",
      which is also the name search engines show, so keep the two in step if
      the heading ever changes.

      The Club History timeline is written into the page from the fixed
      milestones in scripts/render-timeline.mjs (club established January 20,
      2026; website launch July 1, 2026; first sponsor partnership July 20,
      2026; Legion partnership July 24, 2026; incorporation August 10, 2026;
      one-year anniversary January 20, 2027) and every tournament in
      assets/tournaments.json, oldest first. A tournament uses the photos
      from the gallery section with the same title in assets/gallery.json,
      and shows a note instead when no photos have been added yet. Each date
      and card is a button: clicking it opens the details in a full-screen
      window like the gallery lightbox (assets/timeline.js), with the story,
      tournament details, links and up to four photos. Escape, the Close
      button or a click outside closes the window and returns focus to the
      date. The detail blocks sit hidden in the page, so the timeline still
      reads without JavaScript.

      Listen controls under the page intro read the whole page aloud with a
      local voice from the browser (assets/read-along.js with
      assets/read-aloud.js), with Pause / Resume and Slow / Normal / Fast
      speed choices. Decorative icons are skipped, so each stat and name is
      read once. No controls are added when the browser has no speech feature.

      The odometer cards are filled in by assets/odometers.js from the data
      the site already has, so there is nothing to edit when a number changes:
            - Tournaments - every entry in assets/tournaments.json, which is
              the Upcoming and Past Results lists on tournaments.html
            - Days in existence - days since January 20, 2026 (FOUNDING_DATE
              in assets/odometers.js, kept in step with foundingDate in the
              page's structured data and the established badge)
            - Meetups held - every weekly meeting from assets/meetings.json
              that has ended, from the founding date to now, minus the nights
              in assets/closures.json. A meeting counts after its end time in
              America/Toronto, so the number rises on its own after a meetup.
            - Corporate sponsors - the sponsor cards in the Sponsors section
              of sponsors.html (Community Supporters are not counted)
      Each odometer rolls its digits into place when it scrolls into view;
      reduced-motion visitors see the final numbers at once. The number in
      each card is a fallback for visitors without JavaScript or when a file
      cannot be loaded. Screen readers hear the final number from a visually
      hidden copy beside the rolling digits.

      The page <head> carries an "Organization" structured-data block, written
      by hand with the same @id as the home page's block, so search engines
      treat the two descriptions as one club. Its address and social profiles
      are separate copies - update them here as well as on the home page
      (section 9).

posts-and-news.html - Posts / News
      Every post is written into the page from assets/posts.json by
      scripts/render-posts.mjs during deploy, so each one has its own address
      (#post-id), is readable with JavaScript off, and is listed in the page's
      BlogPosting structured data. assets/blog.js adds the search box, the
      category and month filters and the "Read more" buttons on top. Post
      cards also pick up the pointer spotlight (section 5). Visitors cannot
      submit posts; publishing means editing the JSON.

      The chosen year, month, category and search text are kept in the page
      address (for example
      /posts-and-news?year=2026&month=11&category=Announcement&q=rapid), so a
      copied link opens the same list and Back/Forward restore the filters
      and search box. Search typing waits for a short pause before it adds a
      history entry, so every letter does not fill the Back button. Cards that
      appear after a filter change fade in with a short stagger, and the empty
      message fades in. "Clear all filters" fades the visible cards back in
      together. These fades turn off for reduced-motion visitors.

      Above the results, assets/blog.js adds a result count in a polite live
      region and a row of active filter chips (date, category and search
      text). Each chip has a remove button; removing one updates the list and
      the page address. The chips and count also follow Back/Forward.

      When a post is open, Listen controls, the Share button and the Print
      button sit beside its heading; all are hidden while the post is closed.
      Listen controls are added by assets/blog.js with assets/read-aloud.js.
      They read the post title and full text with a local voice from the
      browser, and the button
      changes to Stop while it reads. While reading, Pause gives a Resume
      button and Slow, Normal and Fast choices set the speed; the speed and
      voice choices are saved in the browser (gcc-read-aloud-speed and
      gcc-read-aloud-voice). Where the browser supports it, the sentence being
      read is highlighted, and a Voice list appears when the device has more
      than one local voice for the page language. Only a voice that the browser
      marks as local is used, so the text is not sent to an online voice. If no
      local voice is found, or speech fails, the controls reset and a short
      status message explains why.
      It stops when the post closes, another post opens, the post is hidden by
      a filter or search, another item starts, the visitor presses Escape or
      the page is left. No audio files are downloaded. If the browser has no
      speech feature, the button is not added. The Share button uses the same
      share menu, copy toast and checkmark as the social row, and its link
      ends with #post-id so it opens that post directly. The Print button opens
      the browser's print dialog with only the open post: its title, date and
      full text, plus the page address at the end (assets/print.js). Other
      posts and the sidebar are left off the paper.

      The search box sits in a sticky toolbar above the list, so search stays
      within reach while reading. It has a clear "x" button (the typed text
      dissolves away when it is clicked) and a live results panel above the
      box as the visitor types; picking a result opens that post and scrolls
      to it. The Categories and Archive
      boxes stay in the sidebar on wide screens; below 992px, where the
      sidebar falls below the list, the toolbar shows a Filters button that
      opens a draggable bottom sheet with the same Categories and Archive
      controls. The button carries a count of active filters, the result
      count and sheet status update as choices change, and the sheet's Clear
      filters button clears the category, date and search together. Close the
      sheet with Show posts, Close, Escape, a backdrop click or a downward drag
      on its handle; focus returns to the Filters button.

      "Read more" opens a post with a measured-height spring reveal and "Show
      less" folds it back the same way, cancelling any running animation
      cleanly if the button is pressed again quickly. Posts opened from a
      #post-id link and reduced-motion visitors open and close at once.

events-calendar.html - Events Calendar
      Month grid plus a list view of what is coming up (a visitor's last choice
      is remembered). The list shows the shown month from today on; at the end
      of a month, when the club's remaining nights have gone by, it carries on
      into the following weeks instead of showing an empty page. A Jump to
      month control above the grid opens the native month picker so a visitor
      can jump to a distant month without pressing the arrows many times.
      The open month, Month / List view and legend filters are kept in the page
      address, for example
      /events-calendar?month=2027-01&view=list&show=tournaments. The month and
      view are always named; show is added only when at least one legend button
      is off, and lists the visible kinds in the order tuesday, friday,
      tournaments, closures (or none when every kind is hidden); the aliases
      all and events are also accepted for a hand-written link. A Copy link to
      this view button copies that address, so the link opens the same month,
      view and filters. Back and Forward restore each view without adding
      another history entry.
      Recurring Tuesday/Friday meetings come from assets/meetings.json and are
      drawn by assets/calendar.js; tournaments come from
      assets/tournaments.json (the same file that writes
      the tournament cards, so a date is only typed once), any other event
      comes from assets/events.json, and closures come from
      assets/closures.json. Clicking a day opens its details; there are
      "add to calendar" buttons that generate .ics files in the browser. A
      link with ?date=YYYY-MM-DD (search results for events and closures use
      this) opens the calendar in month view on that month and shows that
      day's details at once. Closing the dialog puts focus back on that day,
      and month view is not saved as the visitor's choice. Closing a day opened
      from ?date= removes the date from the address but keeps the month, view
      and filters; the Copy link to this day button still copies a clean
      ?date=YYYY-MM-DD link. A missing or impossible date, month, view or show
      value is ignored. The day dialog also has a Copy link to this day button;
      it copies a ?date=YYYY-MM-DD link for that day, which opens the same way.
      Tab cycles through every control inside the dialog (Close, event venue
      links and buttons, Copy link). In List view, which phones open on, each
      day heading has its own Copy link button that copies the same ?date=
      link.

      Event details show the venue in its own row with two buttons beside it:
      Directions opens Google Maps in a new tab, and Copy address copies the
      full venue text (with the shared toast and checkmark). Weekly meetings
      take their venue from assets/meetings.json, tournaments from
      assets/tournaments.json, and special events from an optional location
      field (or a "Location: ..." line in their description).

      Below the calendar is a short info paragraph and a link to the
      registration form. A Print calendar button beside the Add to Calendar
      buttons opens the browser's print dialog, and the printed page ends with
      the page address.

      The legend below the calendar is a row of toggle buttons: Tuesday
      meetings, Friday meetings, Tournaments & events, and Club closed. Each
      button turns that kind of day on or off in both Month and List view, so
      a visitor can show only tournaments by hiding the other kinds. A closed
      night still hides the weekly meeting even when Club closed is off, so a
      closure never turns into a meeting. When every kind is hidden, a note
      points back to the legend; when a filter leaves List view empty, it says
      so and looks ahead to the next matching days.

      Keyboard: arrow keys move between days, Home/End jump to the ends of the
      week, Page Up / Page Down move a month while keeping the day number, and
      Enter opens the day dialog. The day last opened keeps a gold selected
      ring. The Month / List switch has a sliding gold thumb behind the active
      choice, drawn by assets/calendar.js; without scripts the active button
      keeps its plain gold background. Moving months with the arrows, Page Up /
      Page Down or Today slides the grid or list in from the matching side
      (Today fades in); reduced-motion visitors get the new month at once.

      The day dialog opens with a short backdrop fade and a scale-and-slide
      spring on its panel. The Month / List buttons compress slightly when
      pressed; the selected button stays seated on its gold thumb. Both turn
      off for reduced-motion visitors.

      On phones the day dialog is a panel that rises from the bottom of the
      screen. A grab handle at its top can be dragged down: past the threshold
      the panel closes, and a shorter drag springs back. Focus return, Escape,
      the Close button and the backdrop click stay the same. Reduced-motion
      visitors keep the plain dialog and the drag gesture is off.

      On touch screens, swipe left or right on the month grid or list to move
      to the next or previous month; mostly vertical drags are ignored so
      scrolling stays safe. Press T for Today, M for the month grid and L for
      the list; the keys are ignored while typing or while a dialog or the
      shortcut palette is open. The buttons show small key hints and carry
      aria-keyshortcuts. The keys are also listed in the shortcut palette on
      this page.

tournaments.html - Tournaments
      Three tabs: Upcoming, Completed, and a first-timer guide (joining the
      CFC, registering, rules, notation, penalties). The cards in the first two
      tabs are written into the page from assets/tournaments.json by
      scripts/render-tournaments.mjs during deploy, so they are in the HTML and
      do not need JavaScript; assets/tournaments.js switches tabs. A sliding
      gold thumb glides behind the active tab, like the Month / List switch on
      the calendar; without scripts the active tab keeps its gold background.
      Inactive tabs compress slightly when pressed, matching the other
      buttons; the selected tab stays seated on its gold thumb. This turns off
      for reduced-motion visitors. The guide text and the scoresheet download
      link are written in the HTML. Listen controls at the top of the guide
      read it with a local voice from the browser, with Pause / Resume and
      saved Slow / Normal / Fast speed choices. The "Get a CFC ID
      Number" link in the first-timer guide has no text arrow of its own; the
      shared external-link cue adds its single outward arrow.

      The guide starts with a short saved checklist, added by
      assets/tournament-checklist.js so the protected guide wording stays
      unchanged. Its five steps repeat the guide: visit the club, get a CFC
      membership ID number, register, pay the entry fee, and read the rules.
      Ticks stay in the visitor's browser (gcc-first-tournament-checklist)
      until Reset checklist is pressed; they still work for the current visit
      when browser storage is blocked. The live count and Reset button are
      skipped by the Listen controls. A swipe that starts on the checklist does
      not switch tabs.

      The open tab is kept in the page address as ?tab=completed or ?tab=first
      (Upcoming removes the parameter). Back, Forward and shared links restore
      the tab; old #completed or #first links still work and are tidied to the
      query form. The Upcoming and Past Results tabs show only their names,
      with no card counts on the tabs.

      On touch screens, swipe left or right on either tournament list to move
      between Upcoming, Past Results and Your First Tournament in order. The
      list follows the finger, resists with a rubber band at the first and
      last tab, and springs to the next tab or back into place on release. A
      swipe that starts on a card link does not follow the link. The tab
      buttons, arrow keys, page address and linked cards keep working as
      before; reduced-motion visitors switch without the drag or slide.

      Every card has a stable anchor id such as
      #tournament-trn-2027-01-16-winter-rapid and a Copy link button in its
      links row. Opening a card link from anywhere selects that card's tab
      (Upcoming or Past Results), scrolls it into view and briefly outlines it.
      The button copies a link that opens the right tab; a normal tab click
      leaves the card hash behind. Card links show only their label text; the
      shared external-link cue adds the outward new-tab arrow, so the
      generator does not add a second text arrow. A Print button in the tab
      toolbar prints both tournament lists with their section headings (the
      first-timer guide stays on screen).

      A tournament with photos in assets/gallery.json has a View photos link
      in its links row, next to the results link. It opens that tournament's
      section in the gallery (gallery#gallery-section-002 or similar). The
      match is by title, so a new gallery section with the same title as the
      tournament gets the link on the next deploy.

      Each venue row on a card has two buttons beside the address: Directions
      opens Google Maps in a new tab, and Copy address copies the full venue
      text with the shared copy toast and checkmark. Both are generated from
      the location field in assets/tournaments.json.

      The date decides which tab a card appears in, not the "status" field in
      the JSON: a card moves to Past by itself on the day after its end date.
      scripts/render-tournaments.mjs does that when the page is rebuilt, and
      assets/tournaments.js does the same in the visitor's browser, so the move
      happens even if nobody pushes a change that week. A past card loses its
      "Add to Calendar" button at the same time, because there is nothing left
      to register for.

sponsors.html - Sponsors
      One card per sponsor: logo, name, description, "Visit website" link.
      Then a "Community Supporters" section, which is deliberately plainer -
      names only, no cards and no photos - followed by "Become a Sponsor".

      The "Visit website" links carry rel="sponsored": they are paid or
      in-kind advertising, and search engines are told so. Keep that on a new
      sponsor's link (section 11, CHANGE A SPONSOR). Sponsor cards pick up the
      pointer spotlight (section 5).

merch.html - Merch
      One card per item: photo, name, description. Then "Interested in
      Ordering?" and the refund policy. Orders arrive by email, so there is
      nothing to update on the site when stock changes. Merch cards pick up the
      pointer spotlight (section 5). Selecting a real product photo opens it
      larger in a lightbox with the product name; the two "Photo coming soon"
      cards are not changed. Escape, a backdrop click or the Close button
      dismisses it.

gallery.html - Gallery
      Photos grouped into sections, written into the page from
      assets/gallery.json by scripts/render-gallery.mjs during deploy. Each
      section gets its own heading, a stable anchor built from its id in the
      JSON (#gallery-section-002 or similar), a short "Photos by ..." credit
      line when the section has a credit (all current sections credit Michael
      Khan), and a row of photos. When a section title matches a tournament
      title in assets/tournaments.json, a short links row sits under the
      credit line: Tournament page jumps to that card's anchor, and View Full
      Results opens the tournament's results URL in a new tab when it has one
      (a pending "TBD" shows no results link). The View
      photos links on tournaments.html and the About page timeline jump to
      that anchor; the heading lands below the sticky header and turns gold.
      The grid shows the
      small WebP copies and loads them lazily, so a large gallery does not slow
      the page down. assets/gallery.js adds the fade-in as photos scroll into
      view and the lightbox, which opens the 1600 px WebP rather than the
      multi-megabyte camera original. The lightbox opens with a short scale
      and fade spring; on touch screens, swipe left or right to change photo
      (a mostly vertical drag is ignored so scrolling never changes it). Drag
      a photo down to dismiss it, with a short spring back for short drags.
      Pinch or double-tap to zoom the photo; double-tap again or change photo
      to reset the zoom. The extra motion is off for reduced-motion visitors.
      Where the browser supports fullscreen, a fullscreen button (or the F key)
      toggles it; closing the viewer also leaves fullscreen. The previous and
      next full-size photos preload in the background unless the visitor has
      turned on data saving.

      The lightbox shows "3 of 24" and a sideways row of small thumbnails
      below the caption. The row snaps to a photo and marks the active one in
      gold; choosing a thumbnail jumps to that photo. Only the active thumbnail
      is in the tab order, so keyboard visitors can reach it without stepping
      through every photo. The strip uses the 480 px WebP copies already built
      for the grid.

      A Play / Pause button sits in the top bar of the lightbox. Play moves to
      the next photo every 4 seconds and keeps looping; P toggles it from the
      keyboard. Pause stops on the current photo. Any other viewer control
      (previous or next, a thumbnail, arrow keys, swipe, drag, double-tap zoom,
      fullscreen or Close) stops the slideshow. While the device's reduced
      motion setting or the footer's Reduce motion option is on, the button is
      disabled and says so, and turning Reduce motion on while a slideshow is
      running stops it. The Copy link and Play / Pause buttons stay in the Tab
      order with the other viewer controls. The slideshow uses the full-size
      photos, so a connection is needed to show each new photo.

      A Copy link button sits next to Play / Pause in the top bar of the
      lightbox. It copies a direct link to the photo that is open
      (/gallery?photo=photo-001) and shows the usual checkmark and toast. Each
      photo card carries its stable id in data-photo-id for this. Opening a
      link with ?photo= opens that photo at once; while the viewer is open,
      the page address follows the current photo without adding history
      entries, and closing the viewer removes the photo from the address.
      There is no save or download photo button: visitors may not download
      photos from the site.

faq.html - FAQ
      Nineteen collapsible question/answer pairs written directly in the HTML.
      The page <head> also carries a "FAQPage" structured-data block that is
      regenerated from those same pairs during deploy, so the two cannot drift.
      The plus icon presses in slightly and springs through its 45-degree turn
      through the shared press-spring curve; the whole question panel stays put.
      assets/faq.js adds an Expand / Collapse all answers button above the list
      and a link icon next to each question; opening a question link
      (#faq-q-4) expands that question and scrolls it to the top.

      Every answer also gets a Copy link button at the bottom, added by
      assets/faq.js, which copies a direct link to that question
      (/faq#faq-q-4). Opening the link expands the answer. The button is added
      even when the browser has no speech feature.

      Every answer also gets Listen controls at the bottom, added by
      assets/faq.js with assets/read-aloud.js. They read the question and
      answer with a local voice from the browser, and the button changes to
      Stop while it reads. While reading, Pause gives a Resume button and Slow,
      Normal and Fast choices set the speed; the shared speed and voice choices
      are saved in the browser, a Voice list appears when the device has more
      than one local voice for the page language, and the sentence being read
      is highlighted where the browser supports it. Each Listen button has its
      own accessible name with the question, so a screen reader's button list
      does not show 19 identical names. The controls are created by script, so
      the protected question and answer wording in faq.html stays unchanged.
      Reading stops when that answer closes, a search hides it, another item
      starts, the visitor presses Escape or the page is left. Only a voice the
      browser marks as local is used; if none is found or speech fails, the
      controls reset and a short status message explains why. If the browser
      has no speech feature, the controls are not added.

      A search box above the list filters questions and answers as the visitor
      types. A polite live region says how many questions match. A live
      results panel above the box lists matching questions while typing;
      picking one opens that question and scrolls to it. The clear "x" button
      inside the box dissolves the typed text and empties the box. Press / to
      focus the search box and Escape to clear it. Expand all only opens questions that are visible. Opening a
      #faq-q link clears a search that hides that question. Matching words are
      highlighted in the question and answer, and a short answer snippet
      appears under each matching question so collapsed answers still show
      why they matched. The highlight is added around text only, so the
      protected wording and existing links stay unchanged.

      The search box, result count and Expand / Collapse button sit in a
      sticky toolbar below the header so they stay within reach while
      scrolling. The search text is kept in the page address (?q=refund), so a
      copied link opens the same filtered FAQ and Back/Forward restore the
      box. The count ends with "· 1 filter" while a search is active.

books-for-sale.html - Books for sale
      A hand-written price table: title, author, description, price. Every
      title is an in-page link (#booksTable), so it never points at a cover
      file. assets/books.js catches every normal click, including modifier
      clicks, and opens the cover in the lightbox, so a title right-click or
      copy-link does not expose the image file, with or without JavaScript.
      Hovering a row still previews the cover with a quick fade and small
      scale-in, and selecting the title opens it larger in the page. The hover
      preview only runs on devices with a mouse, and its fade turns off for
      reduced motion. Covers are looked up by name, so the image file must
      match the title exactly (see section 11).

      The email address in the description paragraph above the table is a
      mailto: link with the same copy button used elsewhere on the site
      (assets/copy.js). Wrapping the address does not change the wording.

      The table has a <caption class="sr-only">, so a screen reader hears a name
      for the table but nothing is repeated on the page - the same wording is
      already in the paragraph above it. The column headers are marked as column
      headers, so a screen reader says which column a price belongs to. The
      paragraph above the table says the prices are in CAD and lists the two
      ways to pay (cash or e-transfer). Keep that wording when prices change.

      assets/books.js adds Search books, Sort books and Print controls above
      the table. Search filters rows as the visitor types (every word must
      match the title, author, description or price), with a clear "x" button
      (the typed text dissolves away when it is clicked), a live count and an
      empty message; hover previews hide while filtering. A live results panel
      above the search box lists matching books with author and price while
      typing; picking a result scrolls to the row and flashes it.
      Sort choices are Original order, Title (A-Z), Author (A-Z), Price (low
      to high) and Price (high to low). Sorting moves the existing rows, so the
      caption, headers, cover previews and title links keep working. Original
      order restores the order written in the HTML. The Print button opens the
      print dialog with every book row shown, even if a search is hiding some
      rows on screen.

      The search, sort, Print, active chips, live count and Clear controls sit
      in a sticky toolbar. Below 992px the toolbar stays at hand while the
      table scrolls. The search text and sort choice live in the page address
      (?q=endgame&sort=title); defaults are left out, so a copied link opens
      the same list and Back/Forward restore the controls. On screens up to
      640px the sort menu becomes a "Sort books" button that opens a draggable
      bottom sheet with the same five choices and a badge for the active sort;
      choosing one closes the sheet. The sheet and toolbar update their live
      count and active filter chips as the search or sort changes, and Clear
      resets both. The sheet also closes with Show books, Close, Escape, a
      backdrop click or a downward drag and returns focus to Sort books.

      The page <head> carries one "Product" entry per book, generated from the
      table by scripts/generate-books-table.mjs, so a price is stated once. The
      Merch page has no prices yet, so it has no Product entries; add them when
      the exec sets prices.

privacy.html - Privacy policy
      Policy text with its own version line near the top:
      "Last updated: December 22, 2026 - Version #7". That line is written by
      hand and is separate from the generated footer date. Bump it whenever the
      policy text changes. The policy is protected wording (section 10), so
      any edit to it needs the exec's approval first. Version #7 adds the
      "Saved in this browser" list of localStorage keys (gcc-theme,
      gcc-text-size, gcc-reduce-motion, gcc-calendar-view, gcc-read-aloud-speed,
      gcc-read-aloud-voice, gcc-first-tournament-checklist and gcc-puzzle-streak)
      and names the footer's Clear saved settings button. Keep that list in step
      with the keys the scripts use.

accessibility.html - Accessibility statement
      What the site aims for (WCAG 2.2 AA), what it does, the known
      limitations, and how to report a barrier. Update the "Last reviewed" line
      when you re-check it. The page promises another format "by email, or in
      large print" only: the club has no phone number, so do not offer one.
      The page names the Listen controls (local voices only, Pause / Resume,
      saved speed and voice choices, sentence highlight, and a message when no
      local voice is found), the saved first-tournament checklist, and the
      gallery slideshow and Copy link button under what the site does. It
      names image protection under what the site does too, and says under
      known limitations that it cannot stop screenshots, screen recording,
      printing, browser developer tools, or opening an image file address
      directly. It notes under known limitations that voices and speed come
      from the visitor's browser or device, that Pause, Resume, a speed change
      or a voice change can start again from the start on some devices, and
      that the sentence highlight is not shown in browsers that do not report
      word positions or do not support the highlight feature. The page also
      names the puzzle's keyboard move controls and the footer's Clear saved
      settings button.

Error pages - see section 7.


==============================================================================
3. WHAT YOU EDIT BY HAND ON A PAGE
==============================================================================

Most changes are just editing text in the .html file and committing. The
things worth knowing before you do:

      Page headings, paragraphs, lists, cards
            Edit the HTML directly. Keep the existing elements and class
            names - assets/style.css is written around them, and several
            scripts look for specific ids and classes.

      A whole new page
            1. Copy an existing page as a starting point.
            2. Set its <title>, meta description and canonical URL, then copy
               the two lines
                     <!-- social-preview:start -->
                     <!-- social-preview:end -->
               in after the canonical link. The sync script fills that block
               from the title, description and canonical you just set.
            3. Put a placeholder <header> / <footer> in it (copy from any
               page) and run the sync script - it fills in the real ones,
               fills the preview tags, and adds the reading-preferences
               script to <head>.
            4. Add the page to the NAV_HREF map in
               scripts/sync-shared-blocks.mjs so its menu link is marked
               active, and to partials/header.html if it belongs in the menu.
            5. Add the page to OFFLINE_PAGES and PRECACHE in sw.js, using its
               clean address (for example "/new-page"), then run
               node scripts/stamp-sw.mjs. stamp-sw fails until every .html
               page is in both lists (section 4.9).
            6. Nothing else. sitemap.xml is rebuilt from the pages in the
               repository on the next deploy (section 8).

      The menu bar or footer
            Never hand-edit these in a page; they are generated. See
            section 5.

      The social preview tags (og:title, twitter:image and friends)
            Also generated - from the page's own title, description and
            canonical link. Edit those instead. See section 5.

      Meeting days, times or addresses
            They appear in several places. See section 9 before changing them.

      The contact email
            It appears in the header "Contact Us" button, the footer, every
            page body, the home-page structured data, and some mailto links
            with a preset subject (merch and refund enquiries). Search the repo
            for goderichchessclub@gmail.com rather than editing page by page.

      Social media links
            The home page social row and the footer "Affiliated Platforms"
            line, plus the sameAs lists in the home-page and About-page
            structured data. The five social buttons are named Facebook,
            Instagram, Chess.com, World Chess and Lichess for screen readers -
            keep those names, and keep share tracking parameters (such as
            Instagram's ?igsh=) out of the address.

      Copyright year
            Automatic. assets/last-updated.js writes the current year into the
            footer, so the HTML only holds a fallback.

      Footer "Last updated" date
            From git history: one date per page, from the commit that last
            touched that page. scripts/stamp-last-updated.mjs writes it into
            assets/last-updated.json, and that file is committed, so run the
            script before committing a page edit (the checks fail if you
            forget). Never set the date by hand - editing the page is what
            changes it.


==============================================================================
4. DATA FILES - CHANGING EVENTS, POSTS, PHOTOS, TOURNAMENTS, BANNERS
==============================================================================

These files are JSON. Two rules cover almost every mistake:

      - Text must be inside "double quotes".
      - Every entry needs a comma after it except the last one in a list.

If a page goes blank or stops showing items after an edit, a missing or extra
comma is the usual cause. Paste the file into jsonlint.com to find it. Commit
the fix; there is nothing to rebuild.

-------------------------------------------------------------------------------
4.1 assets/banner.json - announcement banners
-------------------------------------------------------------------------------
The coloured strip at the top of the home page and the error pages.
Currently an array, and every entry in it is displayed:

      [
        {
          "enabled": true,
          "id": "banner-winter-rapid",
          "style": "urgent",
          "message": "Goderich Winter Rapid registration closes in:",
          "linkText": "Tournament Details",
          "linkUrl": "tournaments",
          "countdown": { "enabled": true, "deadlineUTC": "2027-01-16T02:00:00Z" }
        }
      ]

      enabled       false hides a banner without deleting it.
      style         "urgent" (red) or "info" (neutral).
      message       the sentence shown.
      linkText/linkUrl   optional button; linkUrl is a page name such as
                         "tournaments", or a full https:// address.
      countdown     optional. deadlineUTC is a UTC timestamp; when it passes the
                    banner hides itself automatically. That is why old event
                    banners can be left in the file - they stop showing on
                    their own. Do not delete past entries; there is no need,
                    and past-date banners are kept as a record.

To show a new banner, add another object to the array with a new "id". To
retire one immediately, set "enabled": false.

Editing this file is not enough by itself. The strip is written into the home
page, so after changing it run:

      node scripts/render-banner.mjs

and commit index.html with the JSON. The deploy cannot do it for you: the
GitHub Pages site is built from this branch as it stands, so a banner that is
only in the JSON is never seen by a visitor. The "announcement banner" check
fails when the two disagree, which is the reminder to run the script.

-------------------------------------------------------------------------------
4.2 assets/events.json - events that are not tournaments
-------------------------------------------------------------------------------
Calendar events that are not a regular Tuesday/Friday meeting and not a
tournament - a simul, a guest speaker, a club social. Tournaments belong in
assets/tournaments.json (section 4.5) and appear on the calendar from there, so
they are never typed twice.

      [
        {
          "id": "evt-2027-01-16-tourney",
          "date": "2027-01-16",
          "time": "9:00 AM - 4:00 PM",
          "title": "Goderich Winter Rapid",
          "location": "Lakeshore United Church, 56 North St, Goderich, ON",
          "description": "Time Control: ..."
        }
      ]

      date          YYYY-MM-DD, in the local (Eastern) calendar.
      time          free text shown next to the title.
      location      optional venue and address. When present, the event
                    details show it with Directions and Copy address buttons.
                    A line reading "Location: ..." in description is also
                    picked up as the venue and removed from the description.
      description   use "\n \n" for a blank line between paragraphs, as the
                    existing entries do. Long event details work fine here.

Events stay on the calendar for past dates too; that is how the club's history
stays browsable. Delete an entry only if it was added by mistake.

-------------------------------------------------------------------------------
4.3 assets/closures.json - nights the club is closed
-------------------------------------------------------------------------------
      {
        "updated": "2026-11-08",
        "closures": [
          { "date": "2026-11-27", "reason": "Club closed" }
        ]
      }

Add one object per closed date. That day's weekly meeting disappears from the
calendar and the day is shown with the reason instead. Update "updated" to the
day you changed the file. Keep the dates sorted - it is easier to scan.

-------------------------------------------------------------------------------
4.4 assets/posts.json - blog posts
-------------------------------------------------------------------------------
      [
        {
          "id": "post-2026-11-04-holiday-closures",
          "date": "2026-11-04",
          "title": "Holiday closures",
          "category": "Club Update",
          "excerpt": "One or two sentences for the list view.",
          "content": "The full post.\n\nUse \n\n for a paragraph break."
        }
      ]

      - Newest date first; the page builds the month archive from "date".
      - "category" is free text but reuses existing values in the filter
        ("Announcement", "Club Update"). A brand-new category simply adds a new
        filter button.
      - "excerpt" shows in the list; "content" shows when the post is opened.
      - "id" must be unique - any unique string works.

-------------------------------------------------------------------------------
4.5 assets/tournaments.json - tournaments
-------------------------------------------------------------------------------
Drives the Tournaments page tabs, the Events Calendar and the event information
search engines read. One object per tournament:

      id, status, date, endDate, time, title, format, location, entryFee,
      description, resultsUrl, extraLinks

      status        "upcoming" or "completed" - decides which tab it lands in.
      date/endDate  YYYY-MM-DD. A one-day event repeats the same date.
      time          e.g. "9:00 AM - 4:00 PM". Shown on the card, on the Events
                    Calendar, and used by the card's Add to Calendar button.
      format        short line, e.g. "5 rounds . Swiss . 15+10 rapid".
      location      "Venue Name - Street, City, ON POSTAL" - the venue name and
                    address are split on the " - " to build structured data,
                    so keep that separator.
      entryFee      short line shown with the details.
      description   the long text. Basic **bold** markers are supported, and
                    "\n" starts a new line.
      resultsUrl    link to chess-results (or "TBD" while pending).
      extraLinks    optional list of { "label": ..., "url": ... } buttons such
                    as "Join the CFC" and "Register / Inquire". The card
                    shows each label as plain text; the shared external-link
                    cue adds the new-tab arrow.

When a tournament finishes, change "status" to "completed" and add the
resultsUrl. Nothing else needs to change.

-------------------------------------------------------------------------------
4.6 assets/gallery.json - photos
-------------------------------------------------------------------------------
A list of sections; each section has a title and its own list of photos:

      [
        {
          "id": "section-002",
          "title": "Goderich Beachside Rapid",
          "credit": "Michael Khan",
          "photos": [
            {
              "id": "photo-001",
              "filename": "IMG-20260905-WA0019.jpg",
              "caption": "Shown under the photo and in the lightbox",
              "alt": "Plain-language description for screen readers"
            }
          ]
        }
      ]

To add a photo you must do BOTH steps, plus a third one for the thumbnails:

      1. Put the image file in assets/gallery/ - keep it at 1-2 MB at most,
         JPG or PNG, and keep the filename exact (capitalisation matters).
      2. Add an entry for it in assets/gallery.json.
      3. Run:  node scripts/generate-gallery-thumbs.mjs
         (first time only: npm install --no-save sharp)

      - "id" values only need to be unique; numbering can keep counting up.
        The section id also becomes its anchor (#gallery-section-002). The
        photo id is written on each photo card as data-photo-id and used in
        deep links (?photo=photo-001), so keep it stable after a photo has
        been shared.
      - "credit" is shown as a "Photos by ..." line under the section
        heading. All gallery photos currently credit Michael Khan.
      - A section title that matches a tournament title in
        assets/tournaments.json gets a "Tournament page" link and, when the
        tournament has a real results URL, a "View Full Results" link under
        the credit line. No extra gallery field is needed.
      - "caption" may be "" if you do not want one.
      - "alt" describes the photo for visually impaired visitors and for
        search engines; a few words is enough.
      - To add a section, copy a whole { id, title, photos } block.

Step 3 writes three WebP copies of each photo into assets/gallery/thumbs/:
480 px and 960 px for the grid, and a 1600 px copy that the lightbox opens. The
grid shows the small ones instead of the originals, which is what keeps the page
light: a 3 MB camera photo becomes a ~20 KB tile and a ~200 KB lightbox image
instead of the 3 MB original. The copies are committed with the photos, so the
published site never needs sharp.

The check in section 6 fails if a photo is missing its thumbnails, so it is not
possible to forget this step without noticing.

Nothing has to be copied into gallery.html: the photo cards there are written
from this file on every deploy (section 6, step 9), between the
<!-- gallery:start ... --> markers. Editing those cards by hand only lasts
until the next deploy.

There is a short reminder of all this in assets/gallery/Gallery README.txt,
next to the photos.

-------------------------------------------------------------------------------
4.7 assets/books/descriptions.json - the book descriptions
-------------------------------------------------------------------------------
A title -> description map for the books, and the only place the blurbs are
written. The description column of the table in books-for-sale.html is
generated from this file by:

      node scripts/generate-books-table.mjs

The key must match the book's title cell in the table exactly - "Checkmate",
not "Checkmate!" - and a \n in a description starts a new paragraph. The script
stops with a clear message if a book has no description, or a description is
left over with no book.

The deploy workflow runs the script, and the validate workflow runs it with
--check, so editing a description in only one place fails the check instead of
silently drifting. Never edit the generated cells by hand.

-------------------------------------------------------------------------------
4.8 assets/last-updated.json - generated, committed, do not edit
-------------------------------------------------------------------------------
One date per page, from the commit that last touched that page, plus
sitemap.xml with the same dates. scripts/stamp-last-updated.mjs writes both
from git history. They are committed because the site is published from the
main branch: a file that exists only inside the deploy never reaches a
visitor, and the footer date then fetches nothing and stays hidden.

Run it after editing any page, before committing:

      node scripts/stamp-last-updated.mjs

A page with uncommitted changes is dated today, so the date that ships with
the page is the date of that change. node scripts/check-all.mjs runs the same
script with --check and fails when a page was edited without refreshing its
date. Never edit either file by hand.


4.9 sw.js - offline cache version, stamped by script
-------------------------------------------------------------------------------
sw.js is the service worker that saves the whole site for offline use: all 12
content pages and the five error pages, plus the shared files they need.
Gallery photos are left out on purpose. Its PRECACHE list names every page,
stylesheet, script, data file and image it saves, OFFLINE_PAGES names the
pages served from the cache, and CACHE_VERSION is a hash of those files.
scripts/stamp-sw.mjs reads PRECACHE, hashes the matching files and writes the
new version into sw.js, so a deploy that changes any cached file installs a
fresh cache and removes the old gcc-offline-* caches. It also fails if a .html
page in the repository is missing from OFFLINE_PAGES or PRECACHE, or if a
local script a page loads (including the puzzle board that puzzle-loader.js
imports) is missing from PRECACHE. Run it after
changing any cached page or asset (or either list) and commit sw.js:

      node scripts/stamp-sw.mjs

node scripts/check-all.mjs runs the same script with --check and also checks
the syntax of sw.js. The deploy workflow runs it after the generators and
before building the site. Never edit the cache version string by hand.


==============================================================================
5. SHARED HEADER, FOOTER AND SCRIPTS
==============================================================================

HEADER AND FOOTER

      The menu bar and the footer are identical on all 17 pages. They are kept
      in two files - partials/header.html and partials/footer.html - and copied
      into each page by a script.

      The footer has three equal columns: the mailing list card (moved from
      the home page), the display controls with Search & shortcuts and the last
      updated date, and the copyright with the CFC, FIDE, Privacy Policy and
      Accessibility links. Narrow screens stack the three columns. The shared
      footer also loads assets/copy.js so the copy icon in the mailing list
      card works on every page, and assets/image-protection.js to block the
      usual save, drag and select routes for site images.

      To change the menu or footer:

            1. Edit partials/header.html or partials/footer.html.
            2. Run:  node scripts/sync-shared-blocks.mjs
            3. Commit the partial and every page it reports as updated.

      The same sync script also writes the small reading-preferences <script>
      block into every page's <head> (between the preferences markers), using
      a root-absolute path on the error pages. Do not edit that line in a page
      by hand.

      The script also marks the current page's menu link as active, and it
      knows which page is which from the NAV_HREF map inside it. Error pages
      are not in that map, so they highlight nothing - which is correct.

      Do not hand-edit a header or footer in a page: the deploy workflow runs
      the same script with --check and fails the deploy if any page has
      drifted. If it fails, run the script without --check, commit, push again.

      `node scripts/sync-shared-blocks.mjs --check` is safe to run any time to
      see whether the pages agree with the partials.

SOCIAL PREVIEW TAGS

      The tags that decide what a link to a page looks like in Facebook,
      Messenger, WhatsApp, Slack, X or LinkedIn live in the <head> of every
      page, between two markers:

            <!-- social-preview:start ... -->
            ...
            <!-- social-preview:end -->

      They are generated, not typed: og:title, og:description and og:url are
      copied from that page's own <title>, <meta name="description"> and
      <link rel="canonical">, so a page states its title once. The share image
      is the club logo, and its size (196 x 292) is stated in the tags so
      Facebook and Twitter lay the card out correctly.

      To change what a page says when it is shared, edit its <title> or
      description - never the tags between the markers. Then run:

            node scripts/sync-shared-blocks.mjs

      The same script writes all three, so one command keeps the header, the
      footer, the preview tags and the reading-preferences script in step.

      The five error pages have no preview tags on purpose: they have no
      canonical address and are marked noindex.

      The share image is portrait, which is why twitter:card says "summary"
      rather than "summary_large_image". A landscape 1200x630 image would suit
      the large card better; if one is ever made, change the image path, the
      width, the height and the alt text in the SOCIAL map at the top of
      scripts/sync-shared-blocks.mjs, then re-run it.

SHARED SCRIPTS (assets/)

      nav.js            Mobile menu: the hamburger opens it, Escape closes it
                        and returns focus to the button, a click outside closes
                        it. Its accessible name is always "Menu", and
                        aria-expanded says whether it is open. On phones the
                        panel slides and fades in while the links stagger into
                        place, and the three-bar icon morphs into an X. A dim
                        backdrop covers the page, and dragging the open menu
                        upward closes it (off for reduced motion). Also draws
                        the sliding highlight pill behind the active and
                        hovered menu items on desktop. Also adds the soft shadow
                        to the sticky header after the page scrolls past the top
                        (see below). Included by every page.
      press.js          Adds a pressed class on finger and mouse presses so
                        buttons and button-like links respond on phones where
                        CSS :active can be unreliable, and gives every real
                        <button> a spring squeeze on press. Included by every
                        page.
      live-search.js    Shared behaviour for every search bar on the site:
                        wraps the input with a clear "x" button, breaks the
                        typed text apart when "x" is clicked, and shows live
                        results in a panel above the search bar (below it only
                        when a sticky bar leaves less than 120px above).
                        Loaded from the footer on every page.
      back-to-top.js    Adds the floating Back to top button after the first
                        screen, fills a thin gold progress ring around it as
                        the page is read, and moves focus to the top of the
                        page. Included by every page.
      clean-urls.js     Sends /page.html to /page, so each page has one address.
                        Loaded at the end of the content pages (so it never
                        delays the first paint), never by the error pages.
      preferences.js    Larger text and Reduce motion settings in the footer.
                        Loaded in every page's <head> before paint; both
                        choices are saved in the visitor's browser (see
                        READING COMFORT CONTROLS below).
      theme.js          Auto / Light / Dark theme switch in the footer, with a
                        circular wipe where the browser supports view
                        transitions. Auto follows the device light/dark
                        setting, including changes made while the page is
                        open; Light and Dark are saved choices. The choice is
                        saved in the visitor's browser, not on the site.
      home-tabs.js      Switches the home page New to the Club? / Parents &
                        Youth tabs and keeps the open tab in the page address.
                        Loaded only by index.html.
      read-aloud.js     Creates the Listen / Stop, Pause / Resume and Slow /
                        Normal / Fast speed buttons, plus a Voice list when the
                        device offers more than one local voice in the page
                        language. Reads the text with a local voice from the
                        browser. Speed is saved as gcc-read-aloud-speed and the
                        voice choice as gcc-read-aloud-voice. Where the browser
                        reports word positions and supports the CSS Custom
                        Highlight API, the sentence being read is painted with
                        ::highlight(gcc-read-aloud); the page text is not
                        changed. Pause remembers the last word the browser
                        reported, so Resume can continue from there. If the
                        browser reports no word, Resume, speed changes and voice
                        changes start again from the start. Speed and voice
                        changes apply to the current reading from the last word
                        reported. Shows a short status message if no local
                        voice is found or speech fails. Stops on close, on
                        another item, on Escape and on page leave. Used by
                        Posts / News, FAQ, the home page guides, the
                        first-tournament guide and the About page. Also exposes
                        joinSentence, mapDom and joinMaps so FAQ, blog and guide
                        scripts can map cleaned text back to its text nodes
                        without changing protected wording.
      read-along.js     Adds the Listen controls to a whole guide or page marked
                        with data-read-along in the HTML, using read-aloud.js.
                        Loaded by index.html, tournaments.html and about.html.
                        Stops reading when the guide's tab closes. Skips
                        elements marked data-read-along-skip (the checklist
                        count and Reset button). No controls are added without
                        the browser's speech feature.
      tournament-checklist.js
                        Adds the saved checklist at the top of the Your First
                        Tournament guide on tournaments.html. Ticks stay in the
                        browser as gcc-first-tournament-checklist until Reset
                        checklist is pressed. Loaded only by tournaments.html.
      share.js          The share button: device share sheet where available,
                        otherwise Facebook / X / Email / copy link, with a
                        bottom sheet and drag-to-close handle on phone widths.
                        Shows a brief checkmark on the button and the copy toast
                        after a successful share or copy link. It also powers the
                        Share button on an open blog post and exposes its copy
                        and toast helpers for the tournament Copy link buttons.
      last-updated.js   Writes the copyright year and the footer date.
      magnetic.js       Makes the action buttons on the Home, Events Calendar,
                        Tournaments, Sponsors and Merch pages lean toward the
                        mouse pointer and spring back (see below).
      copy.js           Copies the club email or a meeting address to the
                        clipboard, briefly changes its icon to a checkmark and
                        shows a short "Copied to clipboard!" toast (see below).
      action-feedback.js
                        Shows a checkmark and "Added" / "Opening..." on the
                        Add to Calendar and Get in Touch buttons, with a polite
                        live-region toast (see below).
      shortcuts.js      Search & shortcuts palette, loaded on every page
                        including the error pages: ? or Ctrl/Cmd + K opens a
                        site-wide search over pages, FAQ, calendar events,
                        closures, news, tournaments and books, plus quick
                        shortcuts for Events,
                        Tournaments, Rules and Change theme. A filter box at the
                        top narrows the quick list and shows grouped search
                        results as you type; arrow keys, Home/End, Tab and Enter
                        work across both quick items and results. Shift + D
                        changes the theme directly. On the calendar page it
                        also adds Today, Month view and List view. On pages
                        with a search box (Posts / News, FAQ, Books), / focuses
                        it; on other pages / opens the palette. Escape clears
                        a page search or closes the palette. Adds the "Search
                        & shortcuts" button and hint to the footer (see below).
      spotlight.js      Makes the border of meeting cards, content cards
                        (including Club Rules), tournament cards, sponsor
                        cards, blog post cards and merch products glow softly
                        near the pointer (see below).
      style.css         Every style used on the site, including the mobile
                        and dark-mode rules. Page-specific blocks are commented.
      ics.js            Builds the .ics file behind an "add to calendar"
                        button. Times carry the America/Toronto zone and its
                        daylight-saving rules, so an imported meeting lands at
                        the right hour on a phone set to any time zone.
      calendar.js       Draws the Events Calendar page from
                        assets/meetings.json, tournaments.json, events.json
                        and closures.json. Also draws the legend filter
                        buttons, the sliding Month / List thumb, the
                        selected-day ring, the directional month slide, the
                        phone day panel drag and the keyboard navigation (arrow
                        keys, Home/End, Page Up / Page Down).
      banner.js         Shows the announcement strip written into the page
                        from assets/banner.json.
      puzzle-loader.js  Waits until the puzzle is nearly on screen, loads the
                        board, and gives up with a message if it cannot.
      puzzle.js         The puzzle board itself (chessground + chess.js).
      live-eval.js      The optional Stockfish evaluation bar. Downloads the
                        engine from cdnjs only after a click.
      live-game.js      The Live Games panel. Loads the Lichess TV frame only
                        after a click.
      map-facade.js     Turns the two meeting maps into "Show map" buttons, so
                        Google Maps is not contacted until asked.
      external-links.js Adds the new-tab arrow and screen-reader note to links
                        that open in a new tab, including links that page
                        scripts add later. Loaded from the shared footer, so
                        every page gets the same cue; download links and
                        icon-only buttons with a label are handled separately.
      image-protection.js
                        Blocks the usual save and copy routes for site images:
                        sets draggable="false" on every img, marks each
                        image's parent with data-image-guard (except body for
                        the book cover preview), watches for images added later
                        (gallery thumbnails, book cover preview), and cancels
                        pointer contextmenu, dragstart and selectstart when the
                        event point is on a visible image. Keyboard context
                        menus are left alone. Loaded from the shared footer, so
                        every page gets it; works with the image rules at the
                        end of assets/style.css. See IMAGE PROTECTION below.
      print.js          Runs the Print buttons on the home guides, Events
                        Calendar, Tournaments, Books for sale and Posts / News,
                        and adds the page address line that appears only on
                        paper. On Posts / News it prints only the open post.
                        Refreshes the address before printing and when the home
                        guide tab changes. Loaded only by Home, Events
                        Calendar, Tournaments, Books for sale and Posts / News.
      filter-sheet.js   Shared draggable phone filter / sort bottom sheet for
                        Posts / News and Books for sale. Drag it down by the
                        handle, the title row or the top of the filter list.
      offline.js        Registers the offline cache worker for every page and
                        shows the offline badge; loaded from the shared footer.
      merch.js          Opens a real merch photo larger in a lightbox and
                        returns focus to the photo button on close. Loaded only
                        by merch.html.
      blog.js  faq.js  gallery.js  tournaments.js  books.js  odometers.js
      timeline.js
                        Search, filters, collapsibles, the lightbox, the tabs
                        and the About page odometers on those pages. faq.js
                        adds the search box, result count, Clear button,
                        Expand / Collapse all button, question links, match
                        highlighting and answer snippets, plus Listen controls
                        on each answer; gallery.js adds the lightbox open
                        spring, touch swipe, fullscreen button and F key,
                        neighbour preload, counter and thumbnail row, the
                        slideshow Play / Pause button and P key, the Copy link
                        button and ?photo= links for each photo; tournaments.js
                        draws the sliding tab thumb, keeps the open tab in the
                        page address, opens linked cards and adds each card's
                        Copy link button; books.js adds search, sort and print
                        controls plus the live count and empty message; blog.js
                        adds the Listen, Share and Print buttons to an open
                        post; odometers.js fills and rolls the four number
                        cards on the About page; timeline.js opens the Club
                        History detail window on the About page.

      assets/vendor/ holds two third-party libraries (chessground, chess.js)
      and their stylesheets. They are served from the site instead of a CDN,
      so the puzzle works even if that CDN is blocked. Do not edit them; the
      README.txt inside that folder says how to update them.

      MAGNETIC BUTTONS

      assets/magnetic.js is loaded only by index.html, events-calendar.html,
      tournaments.html, sponsors.html and merch.html. It makes the action
      buttons on those pages lean a little toward the mouse pointer and spring
      back when the pointer moves away. It does nothing on phones or tablets,
      for keyboard users, or when the device asks for reduced motion.

      Pressing a magnetic button compresses it slightly (scale 0.97) and adds
      an inset shadow, then releases with a small spring. The spring uses a
      linear() timing curve, with a cubic-bezier fallback for browsers that do
      not support linear(). The effect uses the separate scale property, so it
      combines with the inline transform that assets/magnetic.js sets for the
      lean. The press and shadow are off for reduced motion.

      The lean is capped at 16px and checked against every nearby button and
      control before it is applied. A 4px clearance is kept between borders, so
      a leaning button never touches or overlaps another button (including its
      border), even when they sit close together. A few tight groups also got
      extra spacing: the home hero button row on wide screens, the
      add-to-calendar row, calendar toolbar actions on wide screens, the puzzle
      controls, the promotion picker, the tournament tabs and the tournament
      links.

      Left alone by the magnetic lean on purpose: the social media buttons and
      their share menu, the menu bar (including Contact Us), the theme switch,
      the calendar day squares, the Month / List switch and the selected
      tournament tab. The share button has its own press detent, the calendar
      day squares have their own press state and selected ring, and the Month /
      List switch and tournament tabs have their own sliding thumbs. The
      selected tournament tab stays seated on its thumb; the other tabs still
      lean toward the pointer.

      To add or remove a kind of button, edit the SELECTOR list at the top of
      assets/magnetic.js. To turn the effect off everywhere, delete the
      <script src="assets/magnetic.js"> line from the five pages.

      COPY BUTTONS AND TOAST

      assets/copy.js is loaded by the shared footer on every page, so the copy
      icon next to goderichchessclub@gmail.com in the footer mailing list card
      works everywhere. It also serves the copy icons in the page bodies
      (Sponsors, Accessibility, Books for sale, FAQ and Privacy) and the two
      meeting addresses on Home. A copy button is an ordinary <button> with
      class="copy-btn" and data-copy="the text to copy". On success the icon
      changes to a checkmark for about 1.6 seconds, and the button has a short
      spring press detent. The toast is a live region, so screen readers
      announce it.

      SHARE BUTTON FEEDBACK

      The share button in the social row has the same spring press detent and
      briefly shows a checkmark after a successful device share or after
      "Copy link" in the fallback menu. On wider screens the fallback menu
      opens with a short scale-and-fade spring from the button; its focus,
      Escape, arrow-key and outside-click behaviour is unchanged. The labels
      and menu items are the same. On phone widths (640px or narrower, when the
      browser has no device share sheet) the same menu becomes a bottom sheet:
      it rises from the bottom over a dim backdrop with a grab handle. Drag
      the handle down past the threshold to close, or release a shorter drag
      to spring back; Tab cycles inside the sheet, which also has a Close item
      at the end. The rest of the page is made inert while the sheet is open,
      so focus and screen-reader navigation stay inside it. Escape, a backdrop
      click and the button's own close controls still work, reduced-motion
      visitors get the sheet at once with no drag gesture, and turning the
      device to a wider screen closes the sheet and returns the menu to its
      usual place.

      TOURNAMENT CARD LINKS

      Each tournament card has a stable anchor id built from its JSON id (for
      example #tournament-trn-2027-01-16-winter-rapid). Copy link copies a URL
      with the matching ?tab=completed when the card is in Past Results, shows
      "Link copied!" with a checkmark and a toast. Opening a card link from a
      search result, another page or a shared message selects that card's tab,
      scrolls to it and pulses a gold outline for about 1.8 seconds (no pulse
      for reduced motion). Back, Forward and hash changes follow the card as
      well; a normal tab click removes the card hash from the address. FAQ
      answers and calendar days use the same pill-style Copy link button built
      by window.GCCCopy.copyLinkButton in assets/copy.js; their links are
      #faq-q-N and ?date=YYYY-MM-DD.

      EXTERNAL LINK CUES

      assets/external-links.js runs from the shared footer on every page. Every
      link with target="_blank" gets a small outward arrow after its text and a
      visually hidden "(opens in a new tab)" note for screen readers. Links
      that already have an aria-label (such as the icon-only social buttons)
      get the note added to that label instead of a visible arrow; download
      links are left alone, and button-like links get the hidden note without
      the arrow. Book title links on Books for sale are skipped because
      assets/books.js opens their cover in the page lightbox instead of a new
      tab. The arrow is hidden in print, where existing print styles list the
      full address instead. A MutationObserver lets the script also cue links
      that page scripts add later, such as the puzzle card's "View on Lichess"
      link and the fallback Lichess links if the puzzle cannot load.

      IMAGE PROTECTION

      Site images are protected from the usual save and copy routes. At the
      end of assets/style.css, every img ignores the pointer
      (pointer-events: none), is not selectable and shows no touch callout on
      phones; the same selection and callout rules cover their photo cards
      and lightboxes. assets/image-protection.js runs from the shared footer
      on every page, sets draggable="false" on each img (including images
      added later), marks each image's parent with data-image-guard (except
      body, so the book cover preview does not turn the page into a guard),
      and cancels pointer contextmenu, dragstart and selectstart when the
      event point is on a visible image. Keyboard context menus are not
      cancelled because they do not offer image save options. On touch
      screens the script remembers the last finger point so a long-press menu
      that reports 0,0 is still blocked.

      In Chrome this removes the right-click Save image as menu on desktop
      and the press-and-hold image menu on Android, because Chrome does not
      offer image menu items for an image that ignores the pointer; the
      script cancels those pointer menus for other browsers too. With JavaScript off,
      the stylesheet rules still keep images from being the pointer target, so
      Chrome still hides the image menu items; only the script-added draggable
      attribute and cancelled menus are missing. iOS Safari and other mobile
      browsers get pointer-events: none, -webkit-touch-callout: none and the
      cancelled context menu. Normal clicks, keyboard focus, links and
      buttons that wrap a photo (gallery cards, timeline photos, the header
      logo, merch photo buttons) still work, and screen readers still read
      every alt text. Keyboard context menus are not cancelled, and right-click
      menus on text away from an image are unchanged.

      Book title links use a plain in-page anchor (#booksTable) in the HTML,
      and assets/books.js catches every normal click, including modifier
      clicks, to open the cover in the lightbox. Right-clicking, copying or
      middle-clicking a title never exposes the cover file, even with
      JavaScript off. The lightbox, hover preview and all other images use the
      same rules automatically. The gallery double-click zoom listens on the
      lightbox overlay and checks the image rectangle, because the image itself
      no longer receives pointer events.

      Limits: a browser must receive an image to show it, so no script can
      stop screenshots or screen recording, printing or saving the whole
      page, browser developer tools and the network panel, or typing an image
      file address directly. The protection stops the normal page menus,
      dragging, copying and selecting on the site pages only. Keep this
      explanation honest if the code changes.

      PRINT BUTTONS

      Events Calendar, Tournaments, Books for sale, Posts / News and both home
      guides have Print buttons (assets/print.js) that call the browser's
      print dialog. Those pages also add a page-address line at the end of
      <main> that is hidden on screen and shown only in print; the address is
      refreshed just before printing, so the Parents & Youth guide prints its
      ?tab=parents address. Printing a home guide shows only the guide that is
      open, not the other tab, the rest of the home page or its buttons.
      Printing a post shows only that post (title, date and full text); other
      posts, the sidebar and the buttons are left off the paper. Printing
      Tournaments shows both Upcoming and Past Results with readable section
      headings and hides the first-timer guide and Copy link buttons; printing
      Books shows every book row even when a search is hiding some rows on
      screen. Print buttons, external-link arrows, FAQ snippets, the Listen
      controls and the first-tournament checklist are hidden on paper.

      ACTION FEEDBACK

      assets/action-feedback.js is loaded by Home, Events Calendar and
      Tournaments. It does not add new buttons: it watches clicks on
      .btn-calendar ("Add to Calendar" on the calendar and tournament cards)
      and .btn-rsvp ("Get in Touch" on Home). The clicked button keeps its
      width, swaps its icon and label for a checkmark with "Added" or
      "Opening...", and a polite live-region .action-toast announces the
      result in the bottom corner. Both return to normal after about two
      seconds. Add the script to a new page if you add one of those buttons.

      All the press and spring motion added for copy, share, the FAQ icon, the
      calendar days, the Month / List and tournament tab thumbs and presses,
      the mobile menu, the calendar month slide, the calendar day dialog and
      its phone panel drag, the share menu and its phone bottom sheet drag, the
      post Listen and Share buttons, the gallery slideshow Play / Pause button,
      the book cover preview, the blog card fades, the Back
      to top button, the mobile menu drag, the gallery thumbnail strip and
      fullscreen button, the puzzle piece lift and move cues, the evaluation
      bar slide, the lightbox gestures, the linked-card outline pulse, the
      sticky toolbar filter sheets, the measured-height Read more reveal, the
      tournament swipe and the error-page knight turn off for reduced-motion
      visitors; those controls still change state at once (and puzzle
      vibration is skipped).

      TOUCH PRESS, BACK TO TOP AND MOBILE MENU DRAG

      assets/press.js is loaded by every page. It adds .is-pressed on a finger
      or mouse press to buttons and button-like links, clears it on release,
      cancel, drag or blur, and leaves the selected Month / List and tournament
      tab seated on their thumb. style.css gives controls touch-action:
      manipulation and a small press scale; reduced-motion visitors get no
      scale. This gives phones the same press feel as desktop :active.

      Every real <button> that does not already have its own press rule in
      style.css (the theme switch, calendar days, Month / List tabs, copy,
      share, Listen and lightbox buttons, magnetic buttons and the like) also gets a
      spring squeeze: it shrinks to 0.94 while held and springs back when
      released, using the shared press spring. This covers buttons with no
      hover effect of their own, such as the puzzle of the day controls on
      phones. Links are left alone by the spring squeeze. Keyboard activation
      with Space or Enter gets the same squeeze, and reduced-motion visitors
      get none. To change the list of buttons left to their own press rules,
      edit NO_SQUEEZE at the top of assets/press.js.

      assets/back-to-top.js adds one floating Back to top button to every page.
      It appears after about the first screen, sits above the copy toast, rises
      with a short spring and compresses on press. A thin gold ring around it
      fills as the visitor reads down the page; the ring is visual only and
      the button keeps its "Back to top" name. The click scrolls smoothly, or
      jumps at once for reduced motion, and moves focus to #main-content. It
      is hidden in print.

      On phones the open menu has a dim backdrop. Dragging the menu upward makes
      it follow the finger; past a quarter of its height it snaps closed, and a
      shorter drag springs back. A second finger or a cancelled touch puts the
      menu back in place. Reduced-motion visitors keep the plain toggle, Escape
      and outside-click closes.

      SEARCH & SHORTCUTS PALETTE

      assets/shortcuts.js is loaded by every page, including all five error
      pages. Press ? or Ctrl/Cmd + K to open "Search & shortcuts". The filter
      box has focus when the panel opens and searches the offline index in
      assets/search-index.json, built by scripts/generate-search-index.mjs from
      the twelve content pages (including Privacy and Accessibility), the FAQ
      questions and answers, news posts, tournaments, calendar events from
      assets/events.json, club closures from assets/closures.json, books and
      the shared footer mailing list card (a search match opens
      /#newsletter-heading on the home page).
      The home page New to the Club? guide opens /?tab=new and the Parents &
      Youth guide opens /?tab=parents, so a search match shows that guide tab
      instead of the default New to the Club? tab. An event or closure result opens
      /events-calendar?date=YYYY-MM-DD, so the calendar shows that day's
      details.
      Results are grouped as Pages, Events, Closures, FAQ, News, Tournaments
      and Books, with title matches
      ranked first and group counts in each heading. Groups whose top result
      has a strong title match appear before general pages that only mention
      the words in their body, so Enter opens the specific match. Results
      appear after the quick shortcuts for Events,
      Tournaments, Rules and Change theme. Quick shortcuts and results share
      a fixed-height scrolling area above the search box, so results appear
      above the search box and the box does not move as results load. The
      search box also has the shared clear "x" button with its dissolve
      effect. A multi-word query must match every
      word; typing also filters the quick shortcuts. When nothing matches a
      short note appears, and if the index cannot load the palette says site
      search is unavailable while quick shortcuts still work. Arrow keys move
      through the visible quick items and search results together, Home/End
      jump to the ends, Tab stays inside the panel, and Enter in the filter box
      opens the first visible item; choosing a result closes the palette and
      follows the link. Press Shift + D to change the theme directly from
      anywhere outside a text field, and Escape closes the panel; shortcuts are
      ignored while typing in a field. On pages with a visible search box
      (Posts / News, FAQ and Books), / moves focus into that search box and
      selects any text there, and Escape while in the box clears it and
      refreshes the results. On other pages / opens the Search & shortcuts
      palette so the whole site can be searched. The script adds a "Search &
      shortcuts" button and a short key hint to the footer, so visitors can
      find the panel without knowing the shortcut in advance.

      On the error pages, which have no canonical link and can be served at any
      address, the palette uses root-absolute paths for the search index
      (/assets/search-index.json) and its quick shortcuts. Each error page also
      has a "Search the site" button ([data-shortcuts-open]) in its button row
      that opens the palette; the script listens for clicks on any such button
      anywhere on the page.

      PHONE FILTER AND SORT SHEETS

      assets/filter-sheet.js is the shared bottom sheet behind the Posts / News
      Filters button and the Books for sale Sort books button. It rises from
      the bottom over a dim backdrop with a drag handle, keeps Tab focus
      inside, makes the rest of the page inert while open, and closes on
      Escape, a backdrop click, Close, its Show button or a downward drag past
      the threshold. The handle, the title row (not the Close button) and the
      top of the filter list all start the drag, so the visitor does not have
      to catch the small handle. The list scrolls first; pulling down at its
      top moves the sheet. The sheet follows the finger, the backdrop fades
      with it, and a shorter drag springs back without replaying the slide-in.
      It closes itself when the screen widens past its breakpoint and returns
      focus to the button that opened it. Reduced-motion visitors get the
      sheet with no drag or slide animation.

      OFFLINE CACHE AND BADGE

      sw.js saves a copy of every page on the site - all 12 content pages and
      the five error pages - and the shared files they need (stylesheet,
      scripts, JSON data, search index, logos, tournament images, scoresheet
      PDF, book covers, vendor chess libraries and social icons) in the
      visitor's browser. The scripts behind the Listen controls, the
      first-tournament checklist, and the gallery lightbox and slideshow are in
      that list too, so the controls load offline
      and reading aloud works offline. Gallery photos stay online-only, so a
      slideshow started offline advances without images until the connection
      returns. A first visit
      installs the cache in the background; after that every page opens from
      the saved copy with no connection, and any other address falls back to
      the saved 404 page rather than a browser error. Cached assets are served
      from the saved copy and refreshed when a new cache version activates;
      non-GET requests and other sites are never intercepted. Old
      gcc-offline-* caches are deleted on activation.

      assets/offline.js, loaded from the shared footer, registers sw.js and
      shows a fixed badge at the bottom only while offline: "Offline: showing
      saved pages" when the cache is in control, or "Offline: check your
      connection" when it is not. It checks the connection on page load,
      listens for the browser's online and offline events, and retries every
      few seconds and on focus or visibility while the badge is visible, so
      the badge hides promptly when the connection returns. The badge is a
      status region for screen readers and is hidden in print. Nothing leaves
      the visitor's browser.

      THEME: AUTO, LIGHT AND DARK

      The footer theme switch cycles Auto -> Light -> Dark -> Auto. A first
      visit with no saved choice starts in Auto, which follows the device's
      light/dark setting. Light and Dark are saved choices; selecting Auto
      saves "auto" as well, and the choice is stored in the visitor's browser
      only. While Auto is selected, theme.js listens for device light/dark
      changes and updates the page and the browser theme-color meta tag at
      once, with no circular wipe. The inline script in each page's <head>
      reads the saved value before first paint, so Auto never flashes the
      wrong theme. The toggle has three icons (sun, moon and half-filled Auto)
      and a thumb that slides to the active one; theme.js sets data-theme-mode
      on <html> and data-mode on the button, updates aria-label to "Theme: Auto
      mode", "Theme: Light mode" or "Theme: Dark mode", and keeps the old
      Shift + D shortcut. The circular wipe still runs on a click when view
      transitions are available, and is skipped for reduced-motion visitors.

      READING COMFORT CONTROLS

      Beside the theme switch in the footer are two more buttons: "Larger
      text" and "Reduce motion". assets/preferences.js runs in every page's
      <head> (placed there by the sync script) so a saved choice applies
      before the page paints, and it updates aria-pressed on the buttons.

      Larger text sets data-text-size="large" on <html>, which raises the
      root font size to 120%. Every on-screen font size in style.css uses rem
      (the print sizes stay in pt), so text grows and the rest of the layout
      stays put. The viewport-scaled wordmark and stat numbers use a scaled
      clamp value too, so they grow by the same 20%. The choice is saved in
      the visitor's browser as gcc-text-size = "large"; turning it off removes
      that key. Because the sizes are rem, a visitor's own browser text-size
      setting also works.

      Reduce motion sets data-reduce-motion="true" on <html>. A rule near the
      top of style.css then shortens every animation and transition, removes
      hover zooms and press scales, and skips cross-page view transitions
      (assets/preferences.js also cancels them from the pageswap and pagereveal
      events). Each script that animates something (theme wipe, menu and sheet
      drags, tab and month slides, gallery, puzzle, odometers, magnetic buttons
      and the card spotlight) asks window.GCCMotion.reduced() first. The button
      saves
      gcc-reduce-motion = "on" when pressed and removes the key when pressed
      again. The device's own prefers-reduced-motion setting is always
      respected; the button adds to it. If the device setting changes while a
      page is open, the attribute follows it. The button's aria-pressed state
      shows the saved choice, not the device setting.

      Both choices stay in the visitor's browser and never leave the device.
      Clear saved settings sits in the same footer group as the theme switch,
      Larger text and Reduce motion. It removes every gcc-* key from
      localStorage and resets the theme to Auto, Larger text and Reduce motion
      off, the calendar to its default view, the read-aloud speed to Normal
      and voice to default, the first-tournament checklist to empty and the
      puzzle streak to zero. It sends a gcc:settingscleared event that those
      scripts listen for, and a status line under the controls says "Saved
      settings cleared in this browser." (filled on the next tick so repeated
      presses are announced). The privacy policy (section 1) lists every saved
      key. If browser storage is blocked, both buttons and Clear saved
      settings still work for the current visit, but choices are not saved for
      the next visit. The read-aloud speed (gcc-read-aloud-speed), read-aloud
      voice (gcc-read-aloud-voice), calendar view (gcc-calendar-view), the
      first-tournament checklist ticks (gcc-first-tournament-checklist) and
      puzzle streak (gcc-puzzle-streak) are stored only in the visitor's
      browser and are removed by Clear saved settings.

      PAGE TRANSITIONS AND THEME WIPE

      style.css turns on the browser's own cross-document view transitions
      (@view-transition { navigation: auto; }), so browsers that support it
      fade between pages with no extra script. The page body fades and rises a
      little while the sticky header keeps still. theme.js uses the same
      browser feature for the theme switch: the new theme opens in a circle
      from the toggle and the active icon turns into place. Browsers without
      support load pages as before, and visitors who ask for reduced motion get
      no page transition and switch instantly.

      The sticky header has its own view-transition name, so it stays still
      while page content cross-fades between pages. During a theme switch it
      joins the same circular wipe. Separately, assets/nav.js adds the class
      .is-scrolled to .site-header when the page moves past the top, which adds
      a soft shadow. A 1px hidden sentinel at the top of the page is watched by
      an IntersectionObserver (with a passive scroll fallback for older
      browsers), so no scroll handler runs on every frame.

      SPECULATION RULES

      Each of the 12 content pages has a small <script type="speculationrules">
      block in its <head>. Browsers that support Speculation Rules prerender the
      Events Calendar and Tournaments pages after a short hover on those nav
      links, so the view-transition cross-fade starts with no network wait.
      Other browsers ignore the block. The rule list (href_matches) is repeated
      in each page head; update all 12 pages to change which pages prerender.

      CARD SPOTLIGHT AND NAV PILL

      assets/spotlight.js is loaded by Home, About, Accessibility, Privacy,
      Tournaments, Sponsors, Posts / News and Merch, the pages with meeting,
      content, tournament, sponsor, post, merch or About number cards. It sets
      --mouse-x, --mouse-y and a lit class on the hovered card; style.css
      paints a soft gold ring at the border near the pointer. The four About
      number cards (.stat-card) are in the selector too. It does nothing on
      touch screens or for reduced-motion visitors.

      SYSTEM SETTINGS

      style.css respects two more system preferences. With
      prefers-contrast: more, borders and secondary text get stronger colours
      in both themes. With prefers-reduced-transparency: reduce, the dialogs,
      lightbox, shortcut overlay and header use solid backgrounds instead of
      see-through ones.

      Selected text is gold with deep purple text in the dark theme. In the
      light theme it is a pale Goderich-red wash with dark navy text, so it
      matches the red, white and blue palette instead of the browser default.

      assets/nav.js moves a rounded highlight pill behind the active menu item
      on desktop, glides it to the item under the pointer or keyboard focus,
      and returns it when the pointer leaves. The pill is hidden below 992px,
      where the menu opens as a vertical list and keeps its border highlight.

      ABOUT PAGE NUMBER ODOMETERS

      assets/odometers.js is loaded only by about.html. It fills the four
      number cards from assets/tournaments.json, assets/meetings.json and
      assets/closures.json, and by counting the corporate sponsor cards in
      sponsors.html. Do not hand-edit the counts in the page: the numbers
      written there are fallbacks only. Section 2 explains how each number is
      counted. To change the club's founding date, edit FOUNDING_DATE in
      assets/odometers.js together with the structured data and badge in
      about.html.

      CLUB HISTORY TIMELINE

      assets/timeline.js is loaded only by about.html. The dates, cards and
      hidden detail blocks are written by scripts/render-timeline.mjs. This
      script copies the selected detail block into the full-screen window,
      keeps Tab inside the window, closes on Escape, the Close button or a
      backdrop click, and returns focus to the date that was clicked. The
      fixed milestones live in scripts/render-timeline.mjs; tournament dates
      and photos come from assets/tournaments.json and assets/gallery.json
      (sections 4.5 and 4.6).

      These are shared, so a change here affects every page. Test on a phone
      width and in both themes before pushing.


==============================================================================
6. AUTOMATIC STEPS THAT RUN ON EVERY PUSH
==============================================================================

.github/workflows/static.yml deploys the site. It runs when something is
pushed to main (or when someone starts it from the Actions tab). Its first job
is the same set of checks a pull request runs (validate.yml). The build job
waits for those checks, and the deploy job waits for the build job, so a page
that fails validation is never published. The build job does this in order:

      1. Check out the repository, with full history (the footer dates need it).
      2. Check the shared header, footer and preview tags
             node scripts/sync-shared-blocks.mjs --check
         Fails the deploy if a page's header, footer, social preview tags or
         reading-preferences script differ from what partials/ and the page's
         own title say.
      3. Stamp the footer dates and rebuild the sitemap
             node scripts/stamp-last-updated.mjs
         Rewrites assets/last-updated.json from the commit that last touched
         each page, and sitemap.xml from the pages in the repository with the
         same dates. The committed copies are what the live site serves; this
         step keeps the copy the workflow uploads identical to them.
      4. Generate event structured data
             node scripts/generate-event-schema.mjs
         Rebuilds the Event block in events-calendar.html's <head> from
         assets/tournaments.json and assets/events.json.
      5. Generate FAQ structured data
             node scripts/generate-faq-schema.mjs
         Rebuilds the FAQPage block in faq.html's <head> from the page's own
         question/answer markup.
      6. Generate recurring-meeting structured data
             node scripts/generate-meeting-schema.mjs
         Rebuilds the weekly Tuesday and Friday Event blocks in index.html's
         <head> from assets/meetings.json, with the club closures carried as
         exception dates.
      7. Rebuild the book descriptions
             node scripts/generate-books-table.mjs
         Copies assets/books/descriptions.json into the description column of
         the table in books-for-sale.html (section 4.7).
      8. Rebuild the tournament cards
             node scripts/render-tournaments.mjs
         Writes assets/tournaments.json into the two lists in tournaments.html,
         between the <!-- tournaments:start ... --> markers.
      9. Rebuild the photo gallery
             node scripts/render-gallery.mjs
         Writes the sections and photo cards of assets/gallery.json into
         gallery.html, between the <!-- gallery:start ... --> markers.
      10. Rebuild the club history timeline
             node scripts/render-timeline.mjs
         Writes the milestones and every tournament from
         assets/tournaments.json into about.html, between the
         <!-- timeline:start ... --> markers. Tournament photos come from the
         matching section in assets/gallery.json.
      11. Rebuild the posts
             node scripts/render-posts.mjs
         Writes assets/posts.json into posts-and-news.html, between the
         <!-- posts:start ... --> markers, and their BlogPosting structured
         data between the post-schema markers.
      12. Rebuild the announcement banner
             node scripts/render-banner.mjs
         Writes assets/banner.json into index.html, between the banner markers.
      13. Rebuild the search index
             node scripts/generate-search-index.mjs
         Writes assets/search-index.json from the twelve content pages, FAQ,
         posts, tournaments, calendar events, closures and book table so the
         Search & shortcuts palette can search the whole site without a
         server.
      14. Check the data files
             node scripts/check-data.mjs
         Reads every JSON file the site is built from and fails the deploy on a
         missing photo file, a missing thumbnail, an impossible date, a
         duplicated id or a closure that falls on a day the club does not meet.
      15. Stamp the offline cache version
             node scripts/stamp-sw.mjs
         Hashes the files listed in sw.js PRECACHE and writes the new
         CACHE_VERSION into sw.js, so this deploy installs a fresh offline
         cache and deletes the old gcc-offline-* cache (section 4.9). Runs
         after the generators so the version matches the files actually built.
      16. Build the published site
             node scripts/build-site.mjs
         Copies the pages, assets/ and the root files the site needs into
         dist/ (including the IndexNow key file), and that folder is what gets
         uploaded. The handbook, the build scripts, the partials and the 39 MB
         of camera originals in assets/gallery/ stay in the repository but are
         no longer published. The script fails rather than upload a site with
         a file missing.
      17. Upload dist/ as the github-pages artifact.

The separate deploy job then deploys that artifact to GitHub Pages. Upload and
deploy stay in separate jobs so the artifact list is ready before the deploy
job looks it up, and so Re-run failed jobs retries only the deploy job without
uploading a second artifact with the same name. Do not use Re-run all jobs when
a deploy fails: that runs the build job again and adds a second github-pages
artifact to the same run. Start a new workflow run instead.

After the deploy job succeeds, the indexnow job runs
scripts/submit-indexnow.mjs to tell IndexNow about the changed pages. IndexNow
shares each accepted URL with Bing and the other search engines that take part
(not Google). The job waits until the key file is live at
https://goderichchessclub.com/5eec76804b114ae59a17cb3ec1e8dbb8.txt before it
sends anything. On a normal push it sends only the pages added, changed or
deleted since the last successful deploy on main (normally the pages in that
push). Comparing with the last successful deploy means a failed or cancelled
run does not lose its pages: the next successful run sends them too. When the
key file is added, and on a manual run from the Actions tab, it sends every
page in sitemap.xml. The script retries a temporary network error, HTTP 429 or
HTTP 5xx reply twice before it fails. If the indexnow job still fails, open the
run on the Actions tab and use "Re-run failed jobs"; the site itself is
already deployed. An HTTP 200 or 202 reply means IndexNow received the URLs. It
does not guarantee that they will be indexed. Section 8 has the manual
commands and how to check the results in Bing Webmaster Tools.

Steps 3-15 edit files in the build job copy only - they do not commit anything,
so the repository keeps its hand-written state. Step 16 only writes dist/. That
also means you never need to run any of them by hand, and you should not run
them before committing: the dates would be wrong.

The "structured data" blocks are what Google reads to show rich results.
Three of them are generated at deploy time and wrapped in HTML comment markers:

      faq.html
            <!-- faq-schema:start ... -->  ...  <!-- faq-schema:end -->
      events-calendar.html
            <!-- event-schema:start ... --> ...  <!-- event-schema:end -->
      index.html
            <!-- meetings-schema:start ... --> ... <!-- meetings-schema:end -->

Editing inside those markers is pointless - the next deploy overwrites it.
Editing the visible questions/answers, or the tournaments and events data, is
exactly the right way to change what ends up there.

The tournament lists, the photo gallery and the posts work the same way, with
markers of their own:

      tournaments.html
            <!-- tournaments:start ... --> ... <!-- tournaments:end -->
      gallery.html
            <!-- gallery:start ... --> ... <!-- gallery:end -->
      about.html
            <!-- timeline:start ... --> ... <!-- timeline:end -->
      posts-and-news.html
            <!-- posts:start ... --> ... <!-- posts:end -->
            <!-- post-schema:start ... --> ... <!-- post-schema:end -->

They are filled from assets/tournaments.json, assets/gallery.json and
assets/posts.json on every deploy (section 6, steps 8 to 11), so edit the JSON,
not the cards. The timeline also uses the fixed milestones in
scripts/render-timeline.mjs. The site search index (step 13) is rebuilt from the
same data, so search results follow the JSON and the rendered pages
automatically.

The other two blocks in index.html's <head> - "SportsActivityLocation" and
"Organization" - are hand-written, so their addresses, venue list and social
links have to be updated by hand (see section 9).

CHECKS THAT RUN ON PULL REQUESTS AND BEFORE EVERY DEPLOY

.github/workflows/validate.yml runs on every pull request, and static.yml calls
the same workflow as its first job. It catches the mistakes that a browser
quietly forgives:

      1. Run the repository checks
             node scripts/check-all.mjs
         One script holding one list: the shared header, footer, preview tags
         and reading-preferences script; the data files; the weekly meeting
         details against the pages that state them in prose; the time zones on
         visible times; the generated book, tournament, gallery, post and
         banner blocks; the event, FAQ and meeting structured data;
         the site search index; the IndexNow key file and sitemap; the offline
         cache version in sw.js; and the syntax of sw.js and every script in
         assets/. It runs them all and reports every failure, rather than
         stopping at the first, so one push shows all of the problems.
      2. Validate HTML
             npx --yes html-validate@9.7.1 '*.html'
         Reports malformed markup such as a list nested inside a <p>, a button
         with no type, or an aria attribute on an element that cannot take it.
         Rules live in .htmlvalidate.json.
      3. Check spelling
             node scripts/check-spelling.mjs
         Copies the text from every page's HTML (plus image alt text, link
         titles, aria-labels, placeholders and meta descriptions) and the text
         in the content data files into a temporary folder, then checks them
         with cspell. Scripts, styles, markup, ids and dates are left out.
         Both Canadian/British and American spellings are accepted. Real names
         and local words are listed in .cspell.json; keep that list short and
         fix real typos in the page. The check stops if a page yields no text
         or cspell does not report the expected file count, so a broken
         extractor cannot pass silently. Text that browser scripts add at run
         time is not checked. The temporary folder is deleted when the check
         ends.
      4. Check internal links
             lychee --config .lychee.toml '*.html'
         Reports a link to a page or #anchor that does not exist. Settings live
         in .lychee.toml; external sites are deliberately not checked, because
         a sponsor's website being down is not the club's problem.

The three tools are downloaded by the workflow (cspell through the spelling
script), so the repository still has no package.json and nothing to install
for a normal content edit. (The gallery thumbnail step is the one exception:
it needs sharp, installed ad hoc and never committed.) To run them before
pushing:

      npx --yes html-validate@9.7.1 '*.html'
      node scripts/check-spelling.mjs
      lychee --config .lychee.toml '*.html'

RUNNING THE SITE LOCALLY

      Any static server works; serve from the repository root, because every
      path in the site is relative:

            python3 -m http.server 3000        then open localhost:3000

      Opening the .html files straight from disk is not enough - the calendar,
      gallery, posts and tournaments pages all fetch JSON, which browsers block
      on file:// addresses. The footer date also stays hidden without a server.

NODE

      The scripts need Node 18 or newer. Nothing needs installing - they use
      only Node's built-in modules.


==============================================================================
7. ERROR PAGES
==============================================================================

Five pages, all in the site's own style with the normal header, footer, banner
and footer display controls (theme, Larger text and Reduce motion), each with
a chess joke heading, a short explanation and buttons back to the main pages.
They are marked noindex so search engines do not list them.

      400.html   "That wasn't a legal move."
                 Bad request - the address the server received was malformed.
      403.html   "This square is off-limits."
                 Forbidden - the visitor is not allowed to view that resource.
      404.html   "This move isn't in the book."
                 Not found - the page does not exist, was moved, or a link is
                 broken. This is the one visitors actually see.
      500.html   "We've blundered somewhere."
                 Server error - something failed on the server's side.
      503.html   "Taking a short break."
                 Service unavailable - usually maintenance or an overload.

Worth knowing:

      - GitHub Pages only substitutes its own 404.html for missing pages. It
        cannot produce 400/403/500/503 responses, so those four files are not
        served automatically here; they are kept for a future host that does
        support custom error documents, and can be viewed directly at
        /400.html, /403.html and so on.
      - 404.html is published as-is and is used for any bad address on the
        domain, so a broken link shows it within a second of someone clicking.
      - All five share the standard header, footer, banner and display
        controls. If you change the menu or footer you do not need to touch
        them by hand - the sync script covers the header, footer and the
        reading-preferences script in <head>.
      - Each error page has a "Search the site" button in its button row that
        opens the Search & shortcuts palette, so a visitor who lands on a bad
        address can search the rest of the site. assets/shortcuts.js is loaded
        on these pages too; because they have no canonical link, the palette
        uses root-absolute paths for the search index and quick shortcuts.
      - 404.html's knight returns to the board with a small hop-and-settle
        animation. Hovering or focusing the main button makes it hop again.
        The animation is off for reduced-motion visitors.
      - Their links are root-absolute (/about, /assets/style.css) rather than
        relative, because 404.html is served at whatever address the visitor
        mistyped: on /nope/deep/path a relative "assets/style.css" would ask for
        /nope/deep/assets/style.css. The sync script writes the header and
        footer that way for these five pages only; the other pages keep
        relative links.
      - Pages are not in sitemap.xml on purpose.


==============================================================================
8. FILES YOU RARELY SEE
==============================================================================

5eec76804b114ae59a17cb3ec1e8dbb8.txt
      The IndexNow key file. IndexNow fetches it from
      https://goderichchessclub.com/5eec76804b114ae59a17cb3ec1e8dbb8.txt to
      prove the club owns the domain, so it must stay in the root of the site
      and contain only the key. It is public on purpose, not a secret. Do not
      rename or edit it unless the key is replaced. To replace the key, add the
      new <key>.txt file at the root, remove the old file, update KEY_FILE in
      scripts/submit-indexnow.mjs and the matching name in ROOT_FILES in
      scripts/build-site.mjs (the --check step fails if they differ), and
      update this page.

scripts/submit-indexnow.mjs
      Tells IndexNow that pages were added, changed or deleted. The deploy
      workflow runs it automatically after each successful deploy (section 6).
      It POSTs the host, key, key location and URL list to
      https://api.indexnow.org/indexnow, which shares the URLs with Bing and
      the other search engines that take part (not Google). To run it by hand
      from the repository root:

            node scripts/submit-indexnow.mjs --all
            node scripts/submit-indexnow.mjs --push <before-sha>
            node scripts/submit-indexnow.mjs --changed HEAD~1
            node scripts/submit-indexnow.mjs https://goderichchessclub.com/faq
            node scripts/submit-indexnow.mjs --all --dry-run
            node scripts/submit-indexnow.mjs --check

      --all sends every page in sitemap.xml. --push <before> is the mode the
      deploy workflow uses: it sends every page when the key file changed since
      <before> (or <before> is empty or all zeros), and otherwise the pages
      added, changed or deleted since <before>. --changed <ref> sends the pages
      added, changed or deleted in the commits after <ref> up to HEAD.
      --dry-run prints the JSON request without sending it. --check checks the
      key file, sitemap and build list without using the network. Before
      sending, the script waits until the key file is live at its address; add
      --skip-wait to send without that check.

      To verify that IndexNow has received the URLs, sign in to Bing Webmaster
      Tools at https://www.bing.com/webmasters. Add and verify
      https://goderichchessclub.com/ there first (or import it from Google
      Search Console), then open IndexNow in the left menu to see the URLs Bing
      received. An HTTP 200 or 202 reply means the URLs were received. It does
      not guarantee that search engines will crawl or index them.

sitemap.xml
      The list of the site's real pages and their last-modified dates, used by
      search engines. It is rebuilt on every deploy from the .html files in the
      repository, one entry per page with the date of the last commit that
      touched it, so adding a page is enough - do not edit this file by hand.
      The five error pages are excluded on purpose.

robots.txt
      Tells crawlers they may index everything, and points them at the
      sitemap. Nothing to maintain unless the site should stop being indexed.

CNAME
      One line - goderichchessclub.com - telling GitHub Pages which custom
      domain serves this repository. Do not delete or rename it: the site would
      fall back to the github.io address. DNS for the domain is managed at the
      registrar, not in this repository.

.nojekyll
      An empty file. It tells GitHub Pages to publish the files exactly as they
      are instead of running them through Jekyll, which would ignore some files
      and folders. Leave it alone.

.github/workflows/static.yml
      The deploy workflow described in section 6. It has a checks job, a build
      job that prepares and uploads the site, a separate deploy job that
      publishes the uploaded artifact to GitHub Pages, and an indexnow job that
      submits the changed pages after the deploy succeeds. Keep upload and
      deploy in separate jobs. A broken workflow means the site stops
      updating.

favicon.ico and assets/logos/
      favicon.ico sits in the root because some browsers request it by name.
      The PNG icons (favicon-192.png, apple-touch-icon.png) and the two club
      logos also live in assets/logos/. Every page links to them in its <head>.

assets/vendor/
      Two open-source chess libraries (chessground 9.2.1, GPL-3.0-or-later, and
      chess.js 1.4.0, BSD-2-Clause) plus three chessground stylesheets, served
      from this site so the home page's puzzle board does not depend on a
      third-party CDN. The files are unmodified except that the trailing
      source-map comment was removed. Do not edit them: the README.txt in that
      folder lists the upstream links and the steps for updating them.

goderich-chess.vcf
      A downloadable contact card (name, email, website, address) so a visitor
      can save the club to their phone in one tap. It powers the "Save contact"
      button in the home-page hero. Edit the text inside it if contact details
      change, and keep the filename - the button links to it by name.

assets/downloads/goderich-chess-club-scoresheet.pdf
      The printable scoresheet linked from the Tournaments page. Replace the
      file to update it; keep the filename so the link keeps working.

assets/gallery/Gallery README.txt
      A short note for whoever adds photos, sitting next to the images.

freebuff-sites-build/
      Output from the editor tooling used to maintain the site (assets,
      worker.js, manifest.json, a build log). It is git-ignored, is not part of
      the published site, and can be regenerated - do not edit it and do not
      commit it.

.gitignore
      Lists what git should not track: local server folders, that build
      output and dist/.

dist/
      Made by node scripts/build-site.mjs and uploaded by the deploy workflow.
      It is rebuilt from scratch on every deploy and is never committed. It is
      what the site would serve with the Pages source set to "GitHub Actions";
      today the source is the main branch, so dist/ is a rehearsal of that
      move, not a copy of what is live.

WHAT IS PUBLISHED
      Everything committed to the repository, because GitHub Pages builds from
      the main branch: the pages, assets/, partials/, scripts/, .github/ and
      README.txt. What stays off the site is what .gitignore keeps out - dist/,
      freebuff-sites-build/, node_modules/, artifacts/ - plus the 39 MB of
      camera originals in assets/gallery/, which are committed (so they are
      public addresses) even though no page links to them: the grid, the
      lightbox and the pages all use the WebP copies in assets/gallery/thumbs/.
      build-site.mjs describes the smaller site that would be published from a
      dist/ upload and fails if a page or asset it expects is missing.


==============================================================================
9. FACTS THAT LIVE IN MORE THAN ONE PLACE
==============================================================================

A static site has no single source of truth for text, so a few facts are
repeated. When one of them changes, update all the copies or the site will
contradict itself.

MEETING DAYS, TIMES AND ADDRESSES
      assets/meetings.json is the single copy of the weekly meetings. The
      calendar, the two "add to calendar" buttons, the .ics files and the
      recurring-meeting structured data are all built from it. Change these
      together:
            - assets/meetings.json - one object per meeting. dayOfWeek is
              0 = Sunday ... 6 = Saturday; start and end are "HH:MM" on the
              24-hour clock; time is how it is printed on the calendar and names
              the time zone ("6:00 PM - 8:00 PM Eastern Time"); venueName,
              location (one line, the way a calendar app should show it),
              address, description, firstDate
              (the first night that meeting happens) and calendarStartDate
              (the first night the calendar shows it, or null)
            - index.html - the hero sentence and the two meeting cards
            - index.html - the New to the Club? and Parents & Youth guides on
              the home page repeat the nights, times and venues
            - index.html - the hand-written structured-data blocks in the
              <head>: the "SportsActivityLocation" address and "location"
              list, and the "Organization" address
            - faq.html - the "Where is the chess club located?" and "When does
              the club meet?" answers
            - about.html and privacy.html if they mention the schedule
            - the Friday meeting only exists from its calendarStartDate
              (2026-07-24); leave that as is unless the club's history there
              changes.

      node scripts/check-meetings.mjs reads the time ranges out of index.html
      and faq.html and fails if they no longer match meetings.json, so a change
      made in one place and not the other is caught before it ships. It never
      edits those pages - they are protected wording (section 10).

      Every clock time shown on the site names the club's time zone. Use
      "Eastern Time" after each time ("6:00 PM - 8:00 PM Eastern Time").
      scripts/check-timezones.mjs scans every page (including meta
      descriptions), the text in the content data files (meetings, tournaments,
      posts, events, banners and closures), and goderich-chess.vcf; a clock time
      without "Eastern Time" fails the check.
      The events calendar also appends "Eastern Time" as a fallback when a
      data entry leaves it out. The .ics downloads carry the America/Toronto
      zone with daylight-saving rules, so imported events keep the right hour
      in other time zones.

CONTACT EMAIL
      Header "Contact Us", footer, page bodies, mailto links with preset
      subjects (merch and refund enquiries), the home-page structured data, and
      the tournament descriptions in assets/tournaments.json.

TOURNAMENT DETAILS
      assets/tournaments.json drives the Tournaments page tabs, the Events
      Calendar and the calendar structured data - a date, venue or title is
      typed once. Adding a tournament means one entry in that file, plus a
      banner in assets/banner.json if you want one counting down.
      assets/events.json is only for calendar events that are not tournaments.

CLUB DATES AND THE YEAR IN REVIEW POST
      The club's establishment date (January 20, 2026) appears in the About
      badge, the "Organization" structured data (foundingDate) and
      FOUNDING_DATE in assets/odometers.js. The timeline milestones in
      scripts/render-timeline.mjs repeat it as "established", alongside the
      website launch, first sponsor partnership, Legion partnership,
      incorporation date (August 10, 2026) and one-year anniversary. After
      changing a milestone, run scripts/render-timeline.mjs and commit
      about.html.
      The 2026 Year in Review post in assets/posts.json is a dated snapshot:
      its meetup count, tournament list, sponsors, supporters and photo count
      are copied from the site for 2026. If the 2026 data changes later, edit
      the post text in assets/posts.json and run scripts/render-posts.mjs.

CLOSURES
      assets/closures.json is the only place the calendar looks, but a closure
      is usually also worth a post in assets/posts.json - that is what members
      read.

PRIVACY POLICY VERSION
      privacy.html carries its own "Last updated ... Version #N" line. Update
      it by hand whenever the policy text changes. It is separate from the
      generated footer date and should not be deleted. The current policy is
      Version #7 (December 22, 2026). Version #7 adds the "Saved in this
      browser" list and names the Clear saved settings button; the exec
      requested this update.

PRIVACY POLICY AND THE PUZZLE LIBRARIES
      The policy used to say the puzzle board's two libraries were loaded "from
      the jsDelivr content network" and that jsDelivr might record a visitor's
      IP address. That stopped being true when chessground and chess.js moved
      into assets/vendor/: the site does not contact jsDelivr at all. The exec
      approved the corrected sentence, so Version #6 of the policy now says the
      libraries are served from the club's own hosting, that they are not a
      separate service, and that only Lichess is contacted. If the libraries
      ever come from a content network again, that sentence has to change back,
      with the exec's approval and a new version number.


==============================================================================
10. PROTECTED WORDING - DO NOT REWORD
==============================================================================

Some text on this site is approved wording - legal, official or otherwise
sensitive. Keep it exactly as written, and do not "improve" it while doing
unrelated work (including with automated tools or AI assistants). Formatting
and layout around it can change; the words cannot.

      Index page
            - Intro paragraphs
            - Addresses of Goderich Library and Goderich Legion
            - Club rules

      Shared footer
            - Mailing list card (shown on every page)

      About Us page
            - Mandate
            - Vision Statement
            - Person profiles (board of directors)

      Posts / news page
            - The Legion partnership announcement post

      Events calendar page
            - Info paragraph

      Tournaments page
            - Info paragraph
            - The rules / first-timer guide text

      Sponsors page
            - Info paragraph
            - Each sponsor's description
            - Community supporters stay name-only: no card, no photo

      Merch page
            - Info paragraph
            - Each merch item's description
            - Refund policy

      FAQ page
            - Every answer

      Books for sale page
            - Book titles, authors and prices

      Privacy page
            - The whole policy, including its version line

      Gallery page
            - Photo captions and alt text (they describe real people)

If a change seems to require touching any of the above, raise it with the exec
first rather than editing it.


==============================================================================
11. COMMON TASKS, STEP BY STEP
==============================================================================

ADD A BLOG POST
      1. Add an object to the top of assets/posts.json.
      2. Commit and push.

ADD A SPECIAL EVENT TO THE CALENDAR
      1. Add it to assets/events.json.
      2. Optionally add its date to assets/tournaments.json (section 9).
      3. Optionally add a banner with a countdown to assets/banner.json.
      4. Commit and push.

CLOSE THE CLUB ON A DATE
      1. Add the date to assets/closures.json and update "updated".
      2. Optionally write a post so members see it.
      3. Commit and push.

ADD A TOURNAMENT
      1. Add it to assets/tournaments.json with "status": "upcoming".
         Then run  node scripts/render-tournaments.mjs  and
         node scripts/render-timeline.mjs  and commit the tournaments.html and
         about.html they rewrite. The cards and timeline are baked into those
         pages, so editing only the JSON leaves the site showing the old
         wording - and the deploy's checks stop the publish until the pages
         are re-rendered. A new tournament appears on the About page timeline
         automatically.
      2. Add a matching entry to assets/events.json so it appears on the
         calendar.
      3. Optionally add a banner with the registration deadline.
      4. Commit and push. When it is over you do not have to move the card:
         it goes to Past by itself on the day after the end date. Set
         "status" to "completed" and add resultsUrl when you have the link.

ADD A PHOTO TO THE GALLERY
      1. Put the file in assets/gallery/ (under 1-2 MB).
      2. Add its entry to assets/gallery.json, filename matching exactly.
      3. Run:  node scripts/generate-gallery-thumbs.mjs
         (first time only: npm install --no-save sharp)
      4. If the photo is for a tournament section, run
         node scripts/render-tournaments.mjs and node scripts/render-timeline.mjs
         so the View photos links and the timeline photos follow, and commit
         the pages they rewrite.
      5. Commit the photo, the JSON entry and the new files in
         assets/gallery/thumbs/. Push.

ADD A BOOK
      1. Add a <tr> row to the table in books-for-sale.html with its title,
         author and price. Make the title an in-page link, the way the other
         rows do:
               <a class="book-title-link" href="#booksTable">Title</a>
         Leave the description cell empty - it is generated. assets/books.js
         opens the cover from the title text; the link never points at the
         image file.
      2. Add the description to assets/books/descriptions.json, keyed by the
         title exactly as written in the table.
      3. Run:  node scripts/generate-books-table.mjs
      4. Put its cover in assets/books/images/ named exactly "<Title>.jpg" -
         for example "Checkmate.jpg" for the row titled Checkmate. Watch
         apostrophes and punctuation; they must match the title character for
         character.
      5. Commit and push.

CHANGE A MEETING'S DAY OR TIME
      1. Edit assets/meetings.json (the fields are described in section 9).
      2. Run:  node scripts/generate-meeting-schema.mjs
      3. Update the hero sentence and the meeting cards in index.html, the New
         to the Club? and Parents & Youth guides on the home page, and the two
         answers in faq.html.
         The hero, the cards and the FAQ answers are protected wording: raise
         those wording changes with the exec.
      4. Run:  node scripts/check-meetings.mjs   (it should pass)
      5. Commit and push.

CHANGE THE MENU
      1. Edit partials/header.html.
      2. Run:  node scripts/sync-shared-blocks.mjs
      3. Commit the partial and the pages it lists. Push.

CHANGE A SPONSOR
      1. Edit the card in sponsors.html.
      2. Put the logo in assets/sponsors/ and point the <img> at it.
      3. Keep rel="noopener noreferrer sponsored" on the "Visit website" link:
         the sponsorship is advertising, and search engines are told so.
      4. Commit and push. The Corporate sponsors odometer on the About page
         counts the cards in the Sponsors section, so it updates on its own.

CHANGE THEME COLOURS OR LAYOUT
      Everything is in assets/style.css. Check the result on a narrow window
      (phone menu) and in dark mode, then commit.


==============================================================================
12. TROUBLESHOOTING
==============================================================================

A data page is empty, or stops after a few items
      Almost always JSON: a missing comma, a stray comma before a closing
      bracket, or an unescaped " inside text. Run the file through
      jsonlint.com, fix, commit.

A photo or logo does not appear
      Filename mismatch. GitHub Pages is case-sensitive: "Photo.JPG" is not
      "photo.jpg". Check the path and the exact spelling, and that the file was
      actually committed.

The deploy fails with "page(s) differ from partials"
      A page's header or footer was edited by hand. Run
      node scripts/sync-shared-blocks.mjs, commit, push again.

The checks fail with "does not mention the Tuesday ... meeting"
      assets/meetings.json and the wording on index.html or faq.html have
      drifted apart. Decide which one is right. If the JSON is wrong, fix it.
      If the pages are wrong, they are protected wording: ask the exec before
      changing them. node scripts/check-meetings.mjs shows both sides.

A page or file 404s after a deploy, but it is in the repository
      The live site is built from the main branch, so the file has to be
      committed and pushed - a git-ignored file such as dist/ never reaches a
      visitor. Check the filename character for character, then give the deploy
      a minute.

The footer date is missing on a page
      The line stays hidden when assets/last-updated.json has no entry for that
      page, which happens when a page was added or renamed without re-running
      node scripts/stamp-last-updated.mjs. Run it, commit the page and the file
      together, and the date appears after the next deploy.

A change is not live yet
      Deploys take about a minute. Check the Actions tab for the run; a failed
      run means nothing new was published, and the previous version stays up.

The site is up but a section looks unstyled or broken
      Most likely a script error introduced in assets/style.css or one of the
      shared scripts. Use the browser console (F12) to see the error; the
      previous version keeps serving until the fix is pushed.

Something is wrong with an error page
      Remember only 404.html is used automatically on GitHub Pages (section 7).

A banner will not go away
      Its countdown has not expired and "enabled" is true. Set "enabled":
      false, or correct the deadline in assets/banner.json. Do not delete past
      event entries - they hide on their own once their deadline passes.

A banner edit fails the checks and the site does not update
      The banner text is in two places: assets/banner.json, and a copy of it
      written into index.html. Editing the JSON alone leaves the page saying
      the old sentence, so the "announcement banner" check fails and the deploy
      stops before it publishes anything. Run both scripts, then commit:

            node scripts/render-banner.mjs        # rewrites index.html
            node scripts/stamp-last-updated.mjs   # refreshes its footer date

      Commit assets/banner.json, index.html, assets/last-updated.json and
      sitemap.xml together. Never edit the banner text in index.html by hand:
      the next deploy overwrites it.


==============================================================================
Questions, or a change that does not fit anything above: open an issue in the
repository, or email goderichchessclub@gmail.com.
==============================================================================
