(function () {
  "use strict";

  // Print buttons and a printed page address. Any button with
  // data-print-page opens the browser's print dialog. On the pages that have
  // such a button, a hidden page-address line is added to the end of <main>
  // and shown only on paper.
  function init() {
    // This script is only loaded by the three pages with Print buttons. The
    // address line is added here regardless of when a page script creates its
    // button (the Books toolbar is built by assets/books.js on the same event).
    var main = document.querySelector("main");
    if (main && !main.querySelector(".print-page-address")) {
      var address = document.createElement("p");
      address.className = "print-page-address";
      address.setAttribute("aria-hidden", "true");
      address.textContent = window.location.href;
      main.appendChild(address);
    }
  }

  document.addEventListener("click", function (event) {
    var trigger = event.target && event.target.closest ? event.target.closest("[data-print-page]") : null;
    if (!trigger) return;
    event.preventDefault();
    window.print();
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
