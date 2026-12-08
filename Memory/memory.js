
document.addEventListener("DOMContentLoaded", () => {

  // ==========================================
  // STUDENT AND TOPIC
  // ==========================================

  const studentName =
    localStorage.getItem("studentName") || "Unknown";

  const studentClass =
    localStorage.getItem("studentClass") || "Unknown";

  const topic = localStorage.getItem("memoryTopic");

  const $ = id => document.getElementById(id);

  const board = $("game-board");
  const difficultyModal = $("difficulty-modal");
  const endModal = $("end-modal");
  const endContent = $("end-modal-content");
  const timerEl = $("timer");

  const stopBtn = $("stop-btn");
  const continueBtn = $("continue-btn");
  const againBtn = $("again-btn");
  const finishBtn = $("finish-btn");

  // ==========================================
  // VOCABULARY
  // ==========================================

  const vocab = {

    alphabet: [
      "a","b","c","d","e","f","g","h","i","j",
      "k","l","m","n","o","p","q","r","s","t",
      "u","v","w","x","y","z"
    ],

    animals: [
      "cat","dog","cow","horse","bird","fish",
      "duck","pig","sheep","lion","bear","frog",
      "snake","mouse","rabbit","tiger","goat",
      "ant","bee","owl"
    ],

    colours: [
      "red","blue","green","yellow","orange",
      "purple","pink","brown","black","white"
    ],

    christmas: [
      "candycane","stocking","elf","present",
      "reindeer","santa","sleigh","snowman",
      "star","tree"
    ],

    food: [
      "apple","banana","blueberry","cherry",
      "grape","orange","pear","pineapple",
      "raspberry","strawberry","watermelon",
      "fruit","carrot","corn","cucumber",
      "lettuce","mushroom","onion","peas",
      "beans","potato","pumpkin","tomato",
      "vegetables"
    ],

    transport: [
      "car","bus","train","plane","boat",
      "bike","truck","helicopter","scooter","tram"
    ],

    clothing: [
      "hat","shirt","short","thong","bathers",
      "skirt","jumper","pants","shoes","socks",
      "jacket","umbrella","scarf","beanie",
      "gloves","clothes","dress"
    ],

    emotions: [
      "happy","calm","relaxed","focused",
      "confident","loved","supported","thankful",
      "proud","sad","disappointed","withdrawn",
      "bored","sick","tired","exhausted","lonely",
      "shy","silly","excited","shock","embarassed",
      "annoyed","nervous","stressed","worried",
      "confused","angry","furious","ashamed",
      "teased","jealous","unsafe","scared",
      "pain","frustrated"
    ],

    numbers: [
      "one","two","three","four","five","six",
      "seven","eight","nine","ten","eleven",
      "twelve","thirteen","fourteen","fifteen"
    ]

  };

  if (!topic || !vocab[topic]) {
    if (topic) alert("This topic is not available yet.");
    window.location.href = "hub.html";
    return;
  }

  $("student-info").innerText =
    `${studentName} (${studentClass}) – ${topic.toUpperCase()}`;

  // ==========================================
  // DIFFICULTY
  // ==========================================

  const difficultySettings = {

    easy: {
      columns: 4,
      pairs: 6,
      level: 1,
      label: "Easy"
    },

    middle: {
      columns: 4,
      pairs: 8,
      level: 2,
      label: "Middle"
    },

    hard: {
      columns: 5,
      pairs: 10,
      level: 3,
      label: "Hard"
    }

  };

  // ==========================================
  // GAME STATE
  // ==========================================

  let firstCard = null;
  let secondCard = null;

  let lockBoard = false;
  let isPaused = false;
  let gameEnded = false;

  let matches = 0;
  let attempts = 0;
  let totalMatches = 0;

  let currentLevel = null;

  let timerInterval = null;
  let flipTimeout = null;

  let startTime = 0;
  let elapsedTime = 0;
  let accumulatedTime = 0;

  let attemptId = null;
  let submitted = false;
  let submitting = false;

  // ==========================================
  // SUBMISSION STATUS
  // ==========================================

  const statusEl = document.createElement("p");

  statusEl.id = "submission-status";
  statusEl.setAttribute("aria-live", "polite");

  endContent.appendChild(statusEl);

  function setSubmitting(value) {

    submitting = value;

    againBtn.disabled = value;
    finishBtn.disabled = value;
    continueBtn.disabled = value;

  }

  // ==========================================
  // SHUFFLE
  // ==========================================

  function shuffle(array) {

    for (let i = array.length - 1; i > 0; i--) {

      const j = Math.floor(Math.random() * (i + 1));

      [array[i], array[j]] = [array[j], array[i]];

    }

    return array;

  }

  // ==========================================
  // DIFFICULTY BUTTONS
  // ==========================================

  document.querySelectorAll(".difficulty-options img")
    .forEach(img => {

      const settings = difficultySettings[img.dataset.level];

      if (!settings) return;

      img.title = settings.label;

      img.setAttribute("role", "button");
      img.tabIndex = 0;

      const selectDifficulty = () => {
        if (currentLevel !== null || submitting) return;
        difficultyModal.style.display = "none";
        startGame(img.dataset.level);
      };

      img.addEventListener("click", selectDifficulty);

      img.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          selectDifficulty();
        }
      });

    });

  stopBtn.disabled = true;

  // ==========================================
  // START A NEW GAME
  // ==========================================

  function startGame(level) {

    clearInterval(timerInterval);
    clearTimeout(flipTimeout);

    currentLevel = level;

    const settings = difficultySettings[level];

    attemptId = "memory-" + crypto.randomUUID();

    totalMatches = Math.min(
      settings.pairs,
      vocab[topic].length
    );

    matches = 0;
    attempts = 0;

    firstCard = null;
    secondCard = null;

    lockBoard = false;
    isPaused = false;
    gameEnded = false;

    submitted = false;
    setSubmitting(false);

    elapsedTime = 0;
    accumulatedTime = 0;

    board.innerHTML = "";

    board.style.gridTemplateColumns =
      `repeat(${settings.columns}, minmax(0, 1fr))`;

    endModal.style.display = "none";

    endContent.querySelector(".clap-gif")?.remove();

    statusEl.innerText = "";

    const words = shuffle([...vocab[topic]])
      .slice(0, totalMatches);

    const tiles = [];

    words.forEach(word => {

      tiles.push({
        word,
        type: "sign"
      });

      tiles.push({
        word,
        type: "image"
      });

    });

    shuffle(tiles).forEach(buildCard);

    timerEl.innerText = `${settings.label} | Time: 0s`;

    stopBtn.disabled = false;

    startTimer();

  }

  // ==========================================
  // BUILD THE CARDS
  // ==========================================

  function buildCard(tile) {

    const card = document.createElement("div");

    card.className = "card";

    card.dataset.word = tile.word;
    card.dataset.type = tile.type;

    card.setAttribute("role", "button");
    card.setAttribute("aria-label", "Reveal card");
    card.tabIndex = 0;

    const inner = document.createElement("div");

    inner.className = "card-inner";

    const front = document.createElement("img");

    front.className = "card-front";
    front.alt = "";

if (tile.type === "sign") {
    const signFile = ["colours", "animals","alphabet"].includes(topic)
        ? `sign-${tile.word}.png`
        : `${tile.word}-sign.png`;

    front.src = `../MatchingGame/assets/${topic}/signs/${signFile}`;
} else {
    front.src = `../MatchingGame/assets/${topic}/clipart/${tile.word}.png`;
}

    const back = document.createElement("img");

    back.className = "card-back";

    back.src = `assets/topics/${topic}.png`;
    back.alt = "";

    front.draggable = false;
    back.draggable = false;

    inner.appendChild(front);
    inner.appendChild(back);

    card.appendChild(inner);

    board.appendChild(card);

    card.addEventListener("click", () => {
      flipCard(card);
    });

    card.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        flipCard(card);
      }
    });

  }

  // ==========================================
  // CARD FLIPPING AND MATCHING
  // ==========================================

  function flipCard(card) {

    if (
      lockBoard ||
      isPaused ||
      gameEnded ||
      card.classList.contains("flipped") ||
      card.classList.contains("matched")
    ) return;

    card.classList.add("flipped");

    if (!firstCard) {

      firstCard = card;

      return;

    }

    secondCard = card;

    lockBoard = true;

    attempts++;

    flipTimeout = setTimeout(resolveTurn, 1000);

  }

  function resolveTurn() {

    clearTimeout(flipTimeout);

    if (!firstCard || !secondCard) return;

    const isMatch =
      firstCard.dataset.word === secondCard.dataset.word &&
      firstCard.dataset.type !== secondCard.dataset.type;

    if (isMatch) {

      firstCard.classList.add("matched");
      secondCard.classList.add("matched");

      firstCard.tabIndex = -1;
      secondCard.tabIndex = -1;

      matches++;

    } else {

      firstCard.classList.remove("flipped");
      secondCard.classList.remove("flipped");

    }

    firstCard = null;
    secondCard = null;

    lockBoard = isPaused;

    if (matches === totalMatches) {
      completeGame();
    }

  }

  // ==========================================
  // TIMER
  // ==========================================

  function updateTimer() {

    const milliseconds =
      accumulatedTime +
      (timerInterval !== null ? Date.now() - startTime : 0);

    elapsedTime = Math.floor(milliseconds / 1000);

    timerEl.innerText =
      `${difficultySettings[currentLevel].label} | Time: ${elapsedTime}s`;

  }

  function startTimer() {

    clearInterval(timerInterval);

    startTime = Date.now();

    timerInterval = setInterval(updateTimer, 250);

    updateTimer();

  }

  function pauseTimer() {

    if (timerInterval !== null) {

      accumulatedTime += Date.now() - startTime;

      clearInterval(timerInterval);

      timerInterval = null;

    }

    updateTimer();

  }

  // ==========================================
  // SHARED RESULTS SUBMISSION
  // ==========================================

  async function submitResults() {

    if (submitted) return true;

    if (submitting || !currentLevel) return false;

    // Do not submit a game with no activity.

    if (attempts === 0 && !gameEnded) return true;

    setSubmitting(true);

    statusEl.innerText = "Submitting results...";

    try {

      await window.AuslanSubmission.submit({

        attemptId: attemptId,

        studentName: studentName,
        studentClass: studentClass,

        game: "Memory Match",

        topic:
          topic.charAt(0).toUpperCase() + topic.slice(1),

        highestLevel:
          difficultySettings[currentLevel].level,

        elapsedSeconds: elapsedTime,

        status: gameEnded
          ? "Completed"
          : "Partial",

        // Compatibility with the master spreadsheet.

        score: attempts
          ? Math.round(matches / attempts * 100)
          : 0,

        correct: matches,
        incorrect: Math.max(0, attempts - matches),

        // No individual vocabulary results needed.

        details: []

      });

      submitted = true;

      statusEl.innerText = "Results saved ✓";

      return true;

    } catch (error) {

      console.error("Submission failed:", error);

      statusEl.innerText =
        "Results not confirmed. Please try Finish or Again.";

      return false;

    } finally {

      setSubmitting(false);

    }

  }

  // ==========================================
  // END MENU
  // ==========================================

  function showEndMenu(completed) {

    endContent.querySelector("h2").innerText =
      completed ? "Well Done!" : "Game Paused";

    $("time-result").innerText =
      `Time: ${elapsedTime} seconds`;

    $("score-result").innerText =
      `${difficultySettings[currentLevel].label} – ` +
      `${matches} of ${totalMatches} pairs matched`;

    continueBtn.style.display =
      completed ? "none" : "";

    endModal.style.display = "flex";

  }

  // ==========================================
  // AUTOMATIC COMPLETION
  // ==========================================

  async function completeGame() {

    if (gameEnded) return;

    gameEnded = true;
    isPaused = true;
    lockBoard = true;

    pauseTimer();

    showEndMenu(true);

    // Best times are separate for each difficulty.

    const bestKey =
      `memoryBest_${studentName}_${studentClass}_${topic}_${currentLevel}`;

    const previousBest = localStorage.getItem(bestKey);

    if (
      previousBest === null ||
      elapsedTime < Number(previousBest)
    ) {

      localStorage.setItem(bestKey, elapsedTime);

      const best = document.createElement("p");

      best.className = "clap-gif";
      best.innerText = "New personal best!";

      endContent.appendChild(best);

    }

    // Celebrate every completed game.

    const clap = document.createElement("img");

    clap.src = "assets/auslan-clap.gif";
    clap.alt = "Well done!";
    clap.className = "clap-gif";

    clap.style.width = "150px";
    clap.style.display = "block";
    clap.style.margin = "10px auto";

    endContent.appendChild(clap);

    await submitResults();

  }

  // ==========================================
  // STOP BUTTON
  // ==========================================

  stopBtn.addEventListener("click", () => {

    if (!currentLevel || gameEnded || isPaused) return;

    isPaused = true;
    lockBoard = true;

    pauseTimer();

    // Resolve a pair before showing the menu.

    if (firstCard && secondCard) {
      resolveTurn();
    }

    if (gameEnded) return;

    showEndMenu(false);

  });

  // ==========================================
  // CONTINUE BUTTON
  // ==========================================

  continueBtn.addEventListener("click", () => {

    if (!isPaused || gameEnded || submitting) return;

    endModal.style.display = "none";

    isPaused = false;
    lockBoard = false;

    startTimer();

  });

  // ==========================================
  // AGAIN BUTTON
  // ==========================================

  againBtn.addEventListener("click", async () => {

    if (submitting) return;

    if (!(await submitResults())) return;

    clearInterval(timerInterval);
    clearTimeout(flipTimeout);

    endContent.querySelectorAll(".clap-gif")
      .forEach(el => el.remove());

    startGame(currentLevel);

  });

  // ==========================================
  // FINISH BUTTON
  // ==========================================

  finishBtn.addEventListener("click", async () => {

    if (submitting) return;

    if (!(await submitResults())) return;

    clearInterval(timerInterval);
    clearTimeout(flipTimeout);

    window.location.href = "hub.html";

  });

});
