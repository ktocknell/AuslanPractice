
/* ==================================================
   AUSLAN PRACTICE - SHARED SUBMISSION SYSTEM
   Used by all Auslan games.
   Change the endpoint here if the account changes.
   ================================================== */

(() => {
  "use strict";

  const ENDPOINT = "https://script.google.com/macros/s/AKfycbzOdCT5T3EmDIToOnlbZxLz3oz80yiSy83C-4XG-UXipNcIVQtIDKS2villblXELaBU/exec";

  const randomId = () =>
    Array.from(
      crypto.getRandomValues(new Uint8Array(16)),
      n => n.toString(16).padStart(2, "0")
    ).join("");

  function submit(results) {

    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(ENDPOINT)) {
      return Promise.reject(
        new Error("Submission endpoint not configured")
      );
    }

    return new Promise((resolve, reject) => {

      const nonce = randomId();

      // Create a hidden iframe
      const iframe = document.createElement("iframe");
      iframe.name = "auslan_" + nonce;
      iframe.hidden = true;
      iframe.title = "Results submission";

      // Create the submission form
      const form = document.createElement("form");
      form.hidden = true;
      form.method = "POST";
      form.action = ENDPOINT;
      form.target = iframe.name;

      // Package the game results
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = "payload";
      input.value = JSON.stringify({
        ...results,
        nonce
      });

      form.appendChild(input);

      let timer;

      // Remove temporary submission elements
      const cleanup = () => {
        clearTimeout(timer);
        window.removeEventListener("message", receive);
        form.remove();
        iframe.remove();
      };

      // Wait for confirmation from Google Apps Script
      const receive = event => {

        if (
          !/^https:\/\/([a-z0-9-]+\.)?googleusercontent\.com$/.test(event.origin) &&
          event.origin !== "https://script.google.com"
        ) {
          return;
        }

        const data = event.data;

        if (
          !data ||
          data.type !== "auslan-results" ||
          data.nonce !== nonce
        ) {
          return;
        }

        cleanup();

        if (data.ok === true) {
          resolve({ confirmed: true });
        } else {
          reject(new Error("Server rejected results"));
        }

      };

      window.addEventListener("message", receive);

      document.body.append(iframe, form);

      // Timeout if no confirmation is received
      timer = setTimeout(() => {
        cleanup();
        reject(new Error("No receipt from server"));
      }, 20000);

      // Submit results
      try {
        form.submit();
      } catch (error) {
        cleanup();
        reject(error);
      }

    });

  }

  // Make submission available to every Auslan game
  window.AuslanSubmission = Object.freeze({
    submit
  });

})();
