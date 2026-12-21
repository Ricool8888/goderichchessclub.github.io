(function () {
  "use strict";

  // Print buttons and a printed page address. Any button with
  // data-print-page opens the browser's print dialog. On every page that
  // loads this script, a hidden page-address line is added to the end of
  // <main> and shown only on paper. The address is refreshed before printing
  // and when the home guide tab changes, so pages whose address changes print
  // the address of the view that is open.
  function updateAddress() {
    var main = document.querySelector("main");
    var address = main ? main.querySelector(".print-page-address") : null;
    if (!address) return;
    address.textContent = window.location.href;
  }

  function init() {
    var main = document.querySelector("main");
    if (main && !main.querySelector(".print-page-address")) {
      var address = document.createElement("p");
      address.className = "print-page-address";
      address.setAttribute("aria-hidden", "true");
      main.appendChild(address);
    }
    updateAddress();
  }

  document.addEventListener("click", function (event) {
    var trigger = event.target && event.target.closest ? event.target.closest("[data-print-page]") : null;
    if (!trigger) return;
    event.preventDefault();
    updateAddress();
    window.print();
  });

  window.addEventListener("beforeprint", updateAddress);
  window.GCCPrint = { updateAddress: updateAddress };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
