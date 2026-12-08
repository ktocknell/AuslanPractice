
document.addEventListener("DOMContentLoaded", function () {

  // ==========================================
  // STUDENT INFORMATION
  // ==========================================

  const studentName = localStorage.getItem("studentName") || "";
  const studentClass = localStorage.getItem("studentClass") || "";

  if (!studentName || !studentClass) {
    window.location.href = "../index.html";
    return;
  }

  document.getElementById("student-info").innerText =
    `${studentName} (${studentClass})`;

  // ==========================================
  // ELEMENTS
  // ==========================================

  const gameBoard = document.getElementById("gameBoard");
  const leftSigns = document.getElementById("leftSigns");
  const rightSigns = document.getElementById("rightSigns");
  const levelTitle = document.getElementById("levelTitle");
  const modal = document.getElementById("end-modal");

  const againBtn = document.getElementById("again-btn");
  const continueBtn = document.getElementById("continue-btn");
  const finishBtn = document.getElementById("finish-btn");
  const stopBtn = document.getElementById("stop-btn");
  const scoreDisplay = document.getElementById("score-display");

  // ==========================================
  // VOCABULARY AND LEVELS
  // ==========================================

  const allColours = [
    "red", "blue", "green", "yellow", "orange",
    "purple", "pink", "brown", "black", "white"
  ];

  const pagesPerLevel = 2;

  const levels = [
    { type: "signToImage", decoys: 3 },
    { type: "imageToSign", decoys: 3 },
    { type: "mixed", decoys: 3 },
    { type: "signToImage", decoys: 5 },
    { type: "imageToSign", decoys: 5 },
    { type: "mixed", decoys: 5 }
  ];

  const SAVE_KEY = "coloursSavedProgress_v2";

  // ==========================================
  // GAME STATE
  // ==========================================

  let currentLevel = 0;
  let currentPage = 0;
  let currentColours = [];
  let correctThisPage = 0;

  let gamePaused = false;
  let gameEnded = false;
  let transitioning = false;
  let leavingGame = false;

  let submitted = false;
  let pendingSubmission = null;
  let pageTimeout = null;
  let feedbackTimeout = null;

  let attemptId = "colours-" + crypto.randomUUID();

  let startTime = Date.now();
  let elapsedTime = 0;

  let levelAttempts = createEmptyAttempts();

  function createEmptyAttempts() {
    return levels.map(() => ({
      correct: new Set(),
      incorrect: []
    }));
  }

  // ==========================================
  // SUBMISSION STATUS
  // ==========================================

  const submissionStatus = document.createElement("p");

  submissionStatus.id = "submission-status";
  submissionStatus.style.fontFamily = "sans-serif";
  submissionStatus.style.fontSize = "15px";
  submissionStatus.setAttribute("aria-live", "polite");

  const modalContent =
    document.getElementById("end-modal-content") || modal;

  modalContent.appendChild(submissionStatus);

  function setSubmitting(value) {

    [againBtn, finishBtn, continueBtn, stopBtn].forEach(btn => {
      btn.disabled = value;
      btn.style.pointerEvents = value ? "none" : "";
      btn.style.opacity = value ? "0.5" : "";
    });

  }

  // ==========================================
  // SHUFFLE
  // ==========================================

  function shuffle(array) {

    const result = [...array];

    for (let i = result.length - 1; i > 0; i--) {

      const j = Math.floor(Math.random() * (i + 1));

      [result[i], result[j]] = [result[j], result[i]];

    }

    return result;

  }

  // ==========================================
  // IMAGE FILENAMES
  // ==========================================

  function imagePath(colour, isSign) {

    return isSign
      ? `assets/colours/signs/sign-${colour}.png`
      : `assets/colours/clipart/${colour}.png`;

  }

  // ==========================================
  // TIMER
  // ==========================================

  function getElapsedTime() {

    const runningTime = startTime === null
      ? 0
      : Date.now() - startTime;

    return Math.floor((elapsedTime + runningTime) / 1000);

  }

  function pauseTimer() {

    if (startTime !== null) {

      elapsedTime += Date.now() - startTime;
      startTime = null;

    }

  }

  function resumeTimer() {

    if (startTime === null) {
      startTime = Date.now();
    }

  }

  // ==========================================
  // FEEDBACK
  // ==========================================

  const feedbackImage = document.createElement("img");

  Object.assign(feedbackImage.style, {
    position: "fixed",
    top: "50%",
    left: "50%",
    transform: "translate(-50%, -50%)",
    width: "200px",
    display: "none",
    zIndex: "1000",
    pointerEvents: "none"
  });

  document.body.appendChild(feedbackImage);

  function showFeedback(correct) {

    clearTimeout(feedbackTimeout);

    feedbackImage.src = correct
      ? "assets/correct.png"
      : "assets/wrong.png";

    feedbackImage.style.display = "block";

    feedbackTimeout = setTimeout(() => {
      feedbackImage.style.display = "none";
    }, 800);

  }

  // ==========================================
  // SCORE
  // ==========================================

  function getTotalCorrect() {

    return levelAttempts.reduce(
      (total, level) => total + level.correct.size, 0
    );

  }

  function getTotalIncorrect() {

    return levelAttempts.reduce(
      (total, level) => total + level.incorrect.length, 0
    );

  }

  function updateScore() {

    const correct = getTotalCorrect();
    const incorrect = getTotalIncorrect();

    const percent = correct + incorrect > 0
      ? Math.round(correct / (correct + incorrect) * 100)
      : 0;

    scoreDisplay.innerText = `Score: ${percent}%`;

    return percent;

  }

  // ==========================================
  // SAVE PROGRESS
  // ==========================================

  function saveProgress() {

    if (leavingGame || submitted) return;

    const data = {

      studentName,
      studentClass,
      currentLevel,
      currentPage,
      currentColours,
      attemptId,
      gameEnded,

      elapsedTime:
        elapsedTime +
        (startTime === null ? 0 : Date.now() - startTime),

      levelAttempts: levelAttempts.map(level => ({
        correct: Array.from(level.correct),
        incorrect: level.incorrect
      }))

    };

    try {

      localStorage.setItem(SAVE_KEY, JSON.stringify(data));

    } catch (error) {

      console.warn("Could not save progress:", error);

    }

  }

  function loadProgress() {

    try {

      const data = JSON.parse(localStorage.getItem(SAVE_KEY));

      if (!data) return false;

      if (
        data.studentName !== studentName ||
        data.studentClass !== studentClass
      ) return false;

      if (
        !Number.isInteger(data.currentLevel) ||
        data.currentLevel < 0 ||
        data.currentLevel > levels.length ||
        !Number.isInteger(data.currentPage) ||
        data.currentPage < 0 ||
        data.currentPage >= pagesPerLevel
      ) return false;

      if (data.currentLevel < levels.length &&
          data.currentColours.length &&
          (!Array.isArray(data.currentColours[data.currentPage]) ||
           data.currentColours[data.currentPage].length !== 5)) {
        return false;
      }

      const restoredAttempts = createEmptyAttempts();

      data.levelAttempts.forEach((level, i) => {

        if (!restoredAttempts[i]) return;

        restoredAttempts[i].correct = new Set(level.correct);
        restoredAttempts[i].incorrect = level.incorrect || [];

      });

      currentLevel = data.currentLevel;
      currentPage = data.currentPage;
      currentColours = data.currentColours || [];
      attemptId = data.attemptId || attemptId;
      elapsedTime = Math.max(0, Number(data.elapsedTime) || 0);
      gameEnded = data.gameEnded === true;

      levelAttempts = restoredAttempts;

      return true;

    } catch (error) {

      console.warn("Could not restore progress:", error);

      return false;

    }

  }

  function clearProgress() {

    localStorage.removeItem(SAVE_KEY);

  }

  // ==========================================
  // DISPLAY CORRECT MATCH
  // ==========================================

  function displayMatchedSlot(slot, colour) {

    slot.dataset.matched = "true";
    slot.innerHTML = "";

    const overlay = document.createElement("img");

    overlay.src = imagePath(
      colour,
      slot.dataset.isSign !== "true"
    );

    overlay.className = "overlay";
    overlay.draggable = false;
    overlay.style.pointerEvents = "none";

    slot.appendChild(overlay);

  }

  // ==========================================
  // DRAG AND DROP
  // ==========================================

  function drop(e) {

    e.preventDefault();

    if (gamePaused || gameEnded || transitioning) return;

    const colour = e.dataTransfer
      ? e.dataTransfer.getData("text/plain")
      : e.colour;

    const target = e.currentTarget;

    if (!allColours.includes(colour)) return;
    if (target.dataset.matched === "true") return;

    if (colour === target.dataset.letter) {

      levelAttempts[currentLevel].correct.add(colour);
      correctThisPage++;

      displayMatchedSlot(target, colour);

      document.querySelectorAll(
        `img.draggable[data-letter="${colour}"]`
      ).forEach(img => {
        img.remove();
      });

      showFeedback(true);
      updateScore();

      if (correctThisPage >= gameBoard.children.length) {

        advancePage();

      } else {

        saveProgress();

      }

    } else {

      levelAttempts[currentLevel].incorrect.push(colour);

      showFeedback(false);
      updateScore();
      saveProgress();

    }

  }

  // ==========================================
  // TOUCH SCREEN SUPPORT
  // ==========================================

  function touchStart(e) {

    if (gamePaused || gameEnded || transitioning) return;

    e.preventDefault();

    const target = e.currentTarget;
    const colour = target.dataset.letter;

    const clone = target.cloneNode(true);
    const bounds = target.getBoundingClientRect();

    Object.assign(clone.style, {
      position: "fixed",
      pointerEvents: "none",
      opacity: "0.8",
      zIndex: "10000",
      width: `${bounds.width}px`,
      height: `${bounds.height}px`
    });

    document.body.appendChild(clone);

    function move(touch) {

      clone.style.left =
        `${touch.clientX - bounds.width / 2}px`;

      clone.style.top =
        `${touch.clientY - bounds.height / 2}px`;

    }

    move(e.touches[0]);

    function moveHandler(ev) {

      ev.preventDefault();
      move(ev.touches[0]);

    }

    function cleanup() {

      document.removeEventListener("touchmove", moveHandler);
      document.removeEventListener("touchend", endHandler);
      document.removeEventListener("touchcancel", cleanup);

      clone.remove();

    }

    function endHandler(ev) {

      const touch = ev.changedTouches[0];

      const element = document.elementFromPoint(
        touch.clientX,
        touch.clientY
      );

      const slot = element?.closest(".slot");

      if (slot) {

        drop({
          preventDefault: () => {},
          currentTarget: slot,
          colour
        });

      }

      cleanup();

    }

    document.addEventListener(
      "touchmove", moveHandler, { passive: false }
    );

    document.addEventListener("touchend", endHandler);
    document.addEventListener("touchcancel", cleanup);

  }

  // ==========================================
  // LOAD PAGE
  // ==========================================

  function loadPage() {

    if (gameEnded || currentLevel >= levels.length) return;

    transitioning = false;

    const { type, decoys } = levels[currentLevel];

    gameBoard.innerHTML = "";
    leftSigns.innerHTML = "";
    rightSigns.innerHTML = "";

    levelTitle.innerText =
      `Level ${currentLevel + 1} - Page ${currentPage + 1}`;

    // Select all ten colours across two pages.

    if (currentColours.length === 0) {

      const shuffled = shuffle(allColours);

      currentColours = [
        shuffled.slice(0, 5),
        shuffled.slice(5, 10)
      ];

    }

    const pageColours = currentColours[currentPage];

    correctThisPage = 0;

    // Build the centre board.

    pageColours.forEach(colour => {

      const slot = document.createElement("div");

      slot.className = "slot";
      slot.dataset.letter = colour;

      const showSign =
        type === "imageToSign" ||
        (type === "mixed" && Math.random() < 0.5);

      slot.dataset.isSign = String(showSign);

      slot.style.backgroundImage =
        `url('${imagePath(colour, showSign)}')`;

      slot.style.backgroundSize = "contain";
      slot.style.backgroundPosition = "center";
      slot.style.backgroundRepeat = "no-repeat";

      slot.addEventListener("dragover", e => {
        e.preventDefault();
      });

      slot.addEventListener("drop", drop);

      gameBoard.appendChild(slot);

      // Restore previously matched colours.

      if (levelAttempts[currentLevel].correct.has(colour)) {

        displayMatchedSlot(slot, colour);
        correctThisPage++;

      }

    });

    // Build the draggable cards and distractors.

    const decoysList = shuffle(
      allColours.filter(colour => !pageColours.includes(colour))
    ).slice(0, decoys);

    const remainingColours = pageColours.filter(
      colour => !levelAttempts[currentLevel].correct.has(colour)
    );

    const draggable = shuffle([
      ...remainingColours,
      ...decoysList
    ]);

    draggable.forEach((colour, i) => {

      const img = document.createElement("img");

      img.className = "draggable";
      img.draggable = true;
      img.dataset.letter = colour;

      const matchingSlot = gameBoard.querySelector(
        `.slot[data-letter="${colour}"]`
      );

      const slotShowsSign = matchingSlot
        ? matchingSlot.dataset.isSign === "true"
        : type === "imageToSign" ||
          (type === "mixed" && Math.random() < 0.5);

      // Always show the opposite image to its matching slot.

      img.src = imagePath(colour, !slotShowsSign);

      img.addEventListener("dragstart", e => {

        if (gamePaused || gameEnded || transitioning) {
          e.preventDefault();
          return;
        }

        e.dataTransfer.setData("text/plain", colour);

      });

      img.addEventListener(
        "touchstart", touchStart, { passive: false }
      );

      const wrap = document.createElement("div");

      wrap.className = "drag-wrapper";
      wrap.appendChild(img);

      const side = i < Math.ceil(draggable.length / 2)
        ? leftSigns
        : rightSigns;

      side.appendChild(wrap);

    });

    updateScore();

    if (correctThisPage >= pageColours.length) {
      advancePage();
    } else {
      saveProgress();
    }

  }

  // ==========================================
  // ADVANCE PAGE AND LEVEL
  // ==========================================

  function advancePage() {

    transitioning = true;

    currentPage++;

    if (currentPage >= pagesPerLevel) {

      currentLevel++;
      currentPage = 0;

      // Reshuffle colours for every new level.

      currentColours = [];

    }

    if (currentLevel >= levels.length) {

      completeGame();
      return;

    }

    saveProgress();

    clearTimeout(pageTimeout);

    pageTimeout = setTimeout(() => {

      if (!gamePaused && !gameEnded) {
        loadPage();
      }

    }, 800);

  }

  // ==========================================
  // SHARED RESULTS SUBMISSION
  // ==========================================

  async function submitResults() {

    if (submitted) return true;

    if (pendingSubmission) return pendingSubmission;

    const correct = getTotalCorrect();
    const incorrect = getTotalIncorrect();

    // Do not submit an untouched game.

    if (correct + incorrect === 0) return true;

    setSubmitting(true);

    submissionStatus.innerText = "Saving results...";

    pendingSubmission = (async () => {

      try {

        await window.AuslanSubmission.submit({

          attemptId: attemptId,

          studentName: studentName,
          studentClass: studentClass,

          game: "Matching",
          topic: "Colours",

          score: updateScore(),

          correct: correct,
          incorrect: incorrect,

          elapsedSeconds: getElapsedTime(),

          highestLevel: Math.min(
            currentLevel + 1,
            levels.length
          ),

          status: gameEnded
            ? "Completed"
            : "Partial",

          details: levelAttempts.map((level, i) => ({
            level: i + 1,
            correct: Array.from(level.correct).sort(),
            incorrect: [...level.incorrect]
          }))

        });

        submitted = true;

        clearProgress();

        submissionStatus.innerText = "Results saved ✓";

        return true;

      } catch (error) {

        console.error("Submission failed:", error);

        submissionStatus.innerText =
          "Results could not be confirmed. Please try Finish or Again.";

        return false;

      }

    })();

    try {

      return await pendingSubmission;

    } finally {

      pendingSubmission = null;
      setSubmitting(false);

    }

  }

  // ==========================================
  // END MENU
  // ==========================================

  function showEndModal(isFinished = false) {

    gamePaused = true;

    pauseTimer();

    modal.style.display = "flex";

    continueBtn.style.display = isFinished
      ? "none"
      : "inline-block";

    const finalScore =
      document.getElementById("final-score");

    if (finalScore) {

      finalScore.innerText =
        `Score: ${updateScore()}% | ` +
        `Time: ${getElapsedTime()}s`;

    }

    if (!submitted) {
      submissionStatus.innerText = "";
    }

  }

  // ==========================================
  // AUTOMATIC COMPLETION
  // ==========================================

  async function completeGame() {

    gameEnded = true;
    gamePaused = true;

    clearTimeout(pageTimeout);

    pauseTimer();

    saveProgress();

    showEndModal(true);

    await submitResults();

  }

  // ==========================================
  // STOP BUTTON
  // ==========================================

  stopBtn.onclick = () => {

    if (pendingSubmission) return;

    showEndModal(gameEnded);

    saveProgress();

  };

  // ==========================================
  // CONTINUE BUTTON
  // ==========================================

  continueBtn.onclick = () => {

    if (gameEnded || pendingSubmission || submitted) return;

    modal.style.display = "none";

    gamePaused = false;

    resumeTimer();

    if (transitioning) {

      clearTimeout(pageTimeout);

      loadPage();

    }

  };

  // ==========================================
  // FINISH BUTTON
  // ==========================================

  finishBtn.onclick = async () => {

    if (pendingSubmission || leavingGame) return;

    pauseTimer();

    if (!(await submitResults())) return;

    leavingGame = true;

    clearTimeout(pageTimeout);

    clearProgress();

    window.location.href = "hub.html";

  };

  // ==========================================
  // AGAIN BUTTON
  // ==========================================

  againBtn.onclick = async () => {

    if (pendingSubmission || leavingGame) return;

    pauseTimer();

    if (!(await submitResults())) return;

    clearTimeout(pageTimeout);
    clearTimeout(feedbackTimeout);

    clearProgress();

    currentLevel = 0;
    currentPage = 0;
    currentColours = [];
    correctThisPage = 0;

    levelAttempts = createEmptyAttempts();

    attemptId = "colours-" + crypto.randomUUID();

    startTime = Date.now();
    elapsedTime = 0;

    gamePaused = false;
    gameEnded = false;
    transitioning = false;
    submitted = false;

    feedbackImage.style.display = "none";
    submissionStatus.innerText = "";

    modal.style.display = "none";

    loadPage();

  };

  // ==========================================
  // INITIALISE GAME
  // ==========================================

  loadProgress();

  window.addEventListener("beforeunload", saveProgress);

  if (gameEnded || currentLevel >= levels.length) {

    startTime = null;

    completeGame();

  } else {

    loadPage();

  }

});
