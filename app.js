(() => {
  "use strict";

  const VERSION = "1.0.0";
  const STORAGE_KEY = "zero-study-v1";
  const SUBJECTS = {
    japanese: { name: "国語", icon: "📖", color: "#e11d48", description: "漢字・文法・古文" },
    math: { name: "数学", icon: "➗", color: "#2563eb", description: "計算・関数・図形" },
    english: { name: "英語", icon: "🔤", color: "#7c3aed", description: "単語・文法・表現" },
    science: { name: "理科", icon: "🧪", color: "#059669", description: "化学・物理・生物・地学" },
    social: { name: "社会", icon: "🌏", color: "#d97706", description: "地理・歴史・公民" }
  };

  const QUESTIONS = Object.entries(window.QUESTION_BANK || {}).flatMap(([subject, items]) =>
    items.map((item, index) => ({
      id: `${subject}-${index + 1}`,
      subject,
      unit: item[0],
      question: item[1],
      correct: item[2],
      choices: item.slice(2, 6),
      explanation: item[6]
    }))
  );
  const QUESTION_BY_ID = new Map(QUESTIONS.map((question) => [question.id, question]));

  const $ = (selector) => document.querySelector(selector);
  const elements = {
    homeView: $("#homeView"),
    quizView: $("#quizView"),
    resultView: $("#resultView"),
    streakPill: $("#streakPill"),
    todayButton: $("#todayButton"),
    reviewButton: $("#reviewButton"),
    reviewCount: $("#reviewCount"),
    mixButton: $("#mixButton"),
    subjectGrid: $("#subjectGrid"),
    todaySolved: $("#todaySolved"),
    todayAccuracy: $("#todayAccuracy"),
    totalSolved: $("#totalSolved"),
    totalAccuracy: $("#totalAccuracy"),
    masteredCount: $("#masteredCount"),
    questionTotal: $("#questionTotal"),
    dueCount: $("#dueCount"),
    weakMessage: $("#weakMessage"),
    weakList: $("#weakList"),
    quizModeLabel: $("#quizModeLabel"),
    quizTimer: $("#quizTimer"),
    quizProgress: $("#quizProgress"),
    quizCounter: $("#quizCounter"),
    quizScore: $("#quizScore"),
    questionSubject: $("#questionSubject"),
    questionUnit: $("#questionUnit"),
    questionText: $("#questionText"),
    choices: $("#choices"),
    feedback: $("#feedback"),
    feedbackTitle: $("#feedbackTitle"),
    feedbackText: $("#feedbackText"),
    nextButton: $("#nextButton"),
    quitButton: $("#quitButton"),
    resultScore: $("#resultScore"),
    resultTitle: $("#resultTitle"),
    resultSummary: $("#resultSummary"),
    resultCorrect: $("#resultCorrect"),
    resultTime: $("#resultTime"),
    resultStreak: $("#resultStreak"),
    resultList: $("#resultList"),
    retryWrongButton: $("#retryWrongButton"),
    retrySameButton: $("#retrySameButton"),
    resultHomeButton: $("#resultHomeButton"),
    unitModal: $("#unitModal"),
    unitModalEyebrow: $("#unitModalEyebrow"),
    unitModalTitle: $("#unitModalTitle"),
    unitList: $("#unitList"),
    closeUnitButton: $("#closeUnitButton"),
    settingsModal: $("#settingsModal"),
    settingsButton: $("#settingsButton"),
    closeSettingsButton: $("#closeSettingsButton"),
    progressCode: $("#progressCode"),
    copyProgressButton: $("#copyProgressButton"),
    importProgressButton: $("#importProgressButton"),
    resetButton: $("#resetButton"),
    settingsMessage: $("#settingsMessage"),
    brandButton: $("#brandButton"),
    toast: $("#toast")
  };

  let state = loadState();
  let session = null;
  let timerId = null;
  let toastId = null;

  function emptyState() {
    return { answers: {}, days: {}, createdAt: new Date().toISOString() };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return emptyState();
      return {
        answers: parsed.answers && typeof parsed.answers === "object" ? parsed.answers : {},
        days: parsed.days && typeof parsed.days === "object" ? parsed.days : {},
        createdAt: parsed.createdAt || new Date().toISOString()
      };
    } catch {
      return emptyState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      showToast("記録を保存できませんでした。ブラウザの設定を確認してください。");
    }
  }

  function dateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function shuffle(items) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function recordFor(questionId) {
    return state.answers[questionId] || null;
  }

  function isDue(question) {
    const record = recordFor(question.id);
    return Boolean(record && record.attempts > 0 && record.due && record.due <= Date.now());
  }

  function reviewPool() {
    return QUESTIONS.filter((question) => {
      const record = recordFor(question.id);
      return record && record.attempts > 0 && (record.lastWrong || isDue(question));
    });
  }

  function questionPriority(question) {
    const record = recordFor(question.id);
    let score = Math.random() * 18;
    if (!record || record.attempts === 0) {
      score += 58;
    } else {
      const accuracy = record.correct / record.attempts;
      score += (1 - accuracy) * 44;
      score += Math.max(0, 3 - (record.level || 0)) * 9;
      if (record.lastWrong) score += 90;
      if (isDue(question)) score += 75;
    }
    return score;
  }

  function pickQuestions(pool, count) {
    return [...pool]
      .map((question) => ({ question, score: questionPriority(question) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.min(count, pool.length))
      .map(({ question }) => question);
  }

  function balancedQuestions(perSubject) {
    const selected = Object.keys(SUBJECTS).flatMap((subject) =>
      pickQuestions(QUESTIONS.filter((question) => question.subject === subject), perSubject)
    );
    return shuffle(selected);
  }

  function generateQuestions(config) {
    if (config.type === "today") return balancedQuestions(2);
    if (config.type === "mix") return balancedQuestions(5);
    if (config.type === "review") return pickQuestions(reviewPool(), 20);
    if (config.type === "subject") {
      return pickQuestions(QUESTIONS.filter((question) => question.subject === config.subject), 10);
    }
    if (config.type === "unit") {
      return pickQuestions(
        QUESTIONS.filter((question) => question.subject === config.subject && question.unit === config.unit),
        10
      );
    }
    if (config.type === "custom") {
      return shuffle(config.ids.map((id) => QUESTION_BY_ID.get(id)).filter(Boolean));
    }
    return balancedQuestions(2);
  }

  function showView(view) {
    [elements.homeView, elements.quizView, elements.resultView].forEach((item) => {
      item.classList.toggle("active", item === view);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function formatTime(milliseconds) {
    const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = String(totalSeconds % 60).padStart(2, "0");
    return `${minutes}:${seconds}`;
  }

  function calculateStreak() {
    let cursor = new Date();
    if (!state.days[dateKey(cursor)]?.solved) {
      cursor.setDate(cursor.getDate() - 1);
    }
    let streak = 0;
    while (state.days[dateKey(cursor)]?.solved > 0) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  function totalStats() {
    const records = Object.values(state.answers);
    const attempts = records.reduce((sum, record) => sum + (record.attempts || 0), 0);
    const correct = records.reduce((sum, record) => sum + (record.correct || 0), 0);
    const mastered = records.filter((record) => (record.level || 0) >= 2).length;
    return { attempts, correct, mastered };
  }

  function renderHome() {
    const today = state.days[dateKey()] || { solved: 0, correct: 0 };
    const totals = totalStats();
    const review = reviewPool();
    const streak = calculateStreak();

    elements.streakPill.textContent = `🔥 ${streak}日`;
    elements.reviewCount.textContent = String(review.length);
    elements.todaySolved.textContent = `${today.solved || 0}問`;
    elements.todayAccuracy.textContent = today.solved
      ? `正答率 ${Math.round((today.correct / today.solved) * 100)}%`
      : "まだ未学習";
    elements.totalSolved.textContent = `${totals.attempts}問`;
    elements.totalAccuracy.textContent = totals.attempts
      ? `正答率 ${Math.round((totals.correct / totals.attempts) * 100)}%`
      : "正答率 —";
    elements.masteredCount.textContent = `${totals.mastered}問`;
    elements.questionTotal.textContent = `全${QUESTIONS.length}問`;
    elements.dueCount.textContent = `${review.length}問`;

    elements.subjectGrid.innerHTML = "";
    Object.entries(SUBJECTS).forEach(([subject, meta]) => {
      const questions = QUESTIONS.filter((question) => question.subject === subject);
      const attempted = questions.filter((question) => recordFor(question.id)?.attempts > 0).length;
      const mastered = questions.filter((question) => (recordFor(question.id)?.level || 0) >= 2).length;
      const percent = questions.length ? Math.round((mastered / questions.length) * 100) : 0;

      const button = document.createElement("button");
      button.type = "button";
      button.className = "subject-card";
      button.style.setProperty("--subject", meta.color);
      button.innerHTML = `
        <span class="subject-head">
          <span class="subject-icon" aria-hidden="true">${meta.icon}</span>
          <span>
            <h3>${meta.name}</h3>
            <p>${meta.description}・全${questions.length}問</p>
          </span>
          <span class="subject-arrow" aria-hidden="true">›</span>
        </span>
        <span class="meter" aria-hidden="true"><span style="display:block;height:100%;width:${percent}%;border-radius:inherit;background:${meta.color}"></span></span>
        <span class="subject-foot">
          <span>挑戦 ${attempted}問</span>
          <span>覚えた ${mastered}問（${percent}%）</span>
        </span>
      `;
      button.addEventListener("click", () => openUnitModal(subject));
      elements.subjectGrid.appendChild(button);
    });

    renderWeakUnits();
  }

  function renderWeakUnits() {
    const units = new Map();
    QUESTIONS.forEach((question) => {
      const record = recordFor(question.id);
      if (!record?.attempts) return;
      const key = `${question.subject}:${question.unit}`;
      const current = units.get(key) || {
        subject: question.subject,
        unit: question.unit,
        attempts: 0,
        correct: 0
      };
      current.attempts += record.attempts;
      current.correct += record.correct;
      units.set(key, current);
    });

    const weak = [...units.values()]
      .filter((item) => item.attempts >= 2)
      .map((item) => ({ ...item, accuracy: item.correct / item.attempts }))
      .sort((a, b) => a.accuracy - b.accuracy || b.attempts - a.attempts)
      .slice(0, 3);

    elements.weakList.innerHTML = "";
    if (!weak.length) {
      elements.weakMessage.textContent = units.size
        ? "もう少し解くと、苦手な単元を正確に見つけられます。"
        : "問題を解くと、苦手な単元がここに出ます。";
      return;
    }

    elements.weakMessage.textContent = "正答率が低い単元から表示しています。押すとその単元を練習できます。";
    weak.forEach((item) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "weak-item";
      button.innerHTML = `
        <span>
          <strong>${SUBJECTS[item.subject].name}・${item.unit}</strong>
          <small>${item.attempts}回挑戦</small>
        </span>
        <span class="weak-rate">${Math.round(item.accuracy * 100)}%</span>
      `;
      button.addEventListener("click", () => {
        startQuiz({
          type: "unit",
          subject: item.subject,
          unit: item.unit,
          title: `${SUBJECTS[item.subject].name}・${item.unit}`
        });
      });
      elements.weakList.appendChild(button);
    });
  }

  function openUnitModal(subject) {
    const meta = SUBJECTS[subject];
    const questions = QUESTIONS.filter((question) => question.subject === subject);
    const units = [...new Set(questions.map((question) => question.unit))];

    elements.unitModalEyebrow.textContent = meta.description;
    elements.unitModalTitle.textContent = `${meta.icon} ${meta.name}を勉強する`;
    elements.unitList.innerHTML = "";

    const allButton = document.createElement("button");
    allButton.type = "button";
    allButton.className = "unit-button all";
    allButton.innerHTML = `<span>全単元から10問</span><span>全${questions.length}問</span>`;
    allButton.addEventListener("click", () => {
      closeModal(elements.unitModal);
      startQuiz({ type: "subject", subject, title: `${meta.name}・全単元` });
    });
    elements.unitList.appendChild(allButton);

    units.forEach((unit) => {
      const unitQuestions = questions.filter((question) => question.unit === unit);
      const attempted = unitQuestions.filter((question) => recordFor(question.id)?.attempts > 0).length;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "unit-button";
      button.innerHTML = `<span>${unit}</span><span>${unitQuestions.length}問・挑戦${attempted}問</span>`;
      button.addEventListener("click", () => {
        closeModal(elements.unitModal);
        startQuiz({ type: "unit", subject, unit, title: `${meta.name}・${unit}` });
      });
      elements.unitList.appendChild(button);
    });

    openModal(elements.unitModal);
  }

  function startQuiz(config) {
    const questions = generateQuestions(config);
    if (!questions.length) {
      showToast(config.type === "review"
        ? "復習待ちはまだないよ。今日の10問から始めよう。"
        : "出題できる問題がありませんでした。");
      return;
    }

    session = {
      config,
      title: config.title || "勉強",
      questions: questions.map((question) => ({
        ...question,
        shuffledChoices: shuffle(question.choices)
      })),
      index: 0,
      correct: 0,
      answers: [],
      startedAt: Date.now(),
      answered: false
    };

    elements.quizModeLabel.textContent = session.title;
    showView(elements.quizView);
    startTimer();
    renderQuestion();
  }

  function startTimer() {
    stopTimer();
    const update = () => {
      if (session) elements.quizTimer.textContent = formatTime(Date.now() - session.startedAt);
    };
    update();
    timerId = window.setInterval(update, 500);
  }

  function stopTimer() {
    if (timerId) window.clearInterval(timerId);
    timerId = null;
  }

  function renderQuestion() {
    if (!session) return;
    const question = session.questions[session.index];
    session.answered = false;

    elements.quizCounter.textContent = `${session.index + 1} / ${session.questions.length}`;
    elements.quizScore.textContent = `正解 ${session.correct}`;
    elements.quizProgress.style.width = `${(session.index / session.questions.length) * 100}%`;
    elements.questionSubject.textContent = SUBJECTS[question.subject].name;
    elements.questionUnit.textContent = question.unit;
    elements.questionText.textContent = question.question;
    elements.feedback.hidden = true;
    elements.feedback.className = "feedback";
    elements.choices.innerHTML = "";

    question.shuffledChoices.forEach((choice, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "choice-button";
      button.dataset.choice = choice;
      button.innerHTML = `<span class="choice-letter">${"ABCD"[index]}</span><span></span>`;
      button.lastElementChild.textContent = choice;
      button.addEventListener("click", () => answerQuestion(choice, button));
      elements.choices.appendChild(button);
    });
  }

  function recordAnswer(question, isCorrect) {
    const previous = recordFor(question.id) || {
      attempts: 0,
      correct: 0,
      level: 0,
      lastWrong: false,
      due: null,
      lastAnsweredAt: null
    };
    const now = Date.now();
    const level = isCorrect ? Math.min(3, (previous.level || 0) + 1) : 0;
    const intervals = { 0: 10 * 60 * 1000, 1: 24 * 60 * 60 * 1000, 2: 3 * 24 * 60 * 60 * 1000, 3: 7 * 24 * 60 * 60 * 1000 };

    state.answers[question.id] = {
      attempts: previous.attempts + 1,
      correct: previous.correct + (isCorrect ? 1 : 0),
      level,
      lastWrong: !isCorrect,
      due: now + intervals[level],
      lastAnsweredAt: now
    };

    const todayKey = dateKey();
    const today = state.days[todayKey] || { solved: 0, correct: 0 };
    today.solved += 1;
    today.correct += isCorrect ? 1 : 0;
    state.days[todayKey] = today;
    saveState();
  }

  function answerQuestion(choice, selectedButton) {
    if (!session || session.answered) return;
    session.answered = true;

    const question = session.questions[session.index];
    const isCorrect = choice === question.correct;
    if (isCorrect) session.correct += 1;

    session.answers.push({ question, selected: choice, isCorrect });
    recordAnswer(question, isCorrect);

    [...elements.choices.children].forEach((button) => {
      button.disabled = true;
      if (button.dataset.choice === question.correct) button.classList.add("correct");
      if (button === selectedButton && !isCorrect) button.classList.add("wrong");
    });

    elements.quizScore.textContent = `正解 ${session.correct}`;
    elements.quizProgress.style.width = `${((session.index + 1) / session.questions.length) * 100}%`;
    elements.feedback.hidden = false;
    elements.feedback.classList.add(isCorrect ? "good" : "bad");
    elements.feedbackTitle.textContent = isCorrect ? "⭕ 正解！" : `❌ 正解は「${question.correct}」`;
    elements.feedbackText.textContent = question.explanation;
    elements.nextButton.textContent = session.index === session.questions.length - 1 ? "結果を見る" : "次の問題へ";
    window.setTimeout(() => elements.nextButton.focus({ preventScroll: true }), 30);
  }

  function nextQuestion() {
    if (!session || !session.answered) return;
    if (session.index >= session.questions.length - 1) {
      finishQuiz();
      return;
    }
    session.index += 1;
    renderQuestion();
  }

  function finishQuiz() {
    if (!session) return;
    stopTimer();
    const elapsed = Date.now() - session.startedAt;
    const total = session.questions.length;
    const percent = Math.round((session.correct / total) * 100);
    const wrong = session.answers.filter((answer) => !answer.isCorrect);

    elements.resultScore.textContent = `${percent}%`;
    elements.resultTitle.textContent = percent === 100
      ? "全問正解！"
      : percent >= 80
        ? "かなりできてる！"
        : percent >= 50
          ? "いいペース！"
          : "ここから伸びる！";
    elements.resultSummary.textContent = `${session.title}で${total}問中${session.correct}問正解しました。${wrong.length ? "間違えた問題は復習に入っています。" : "この調子で次の10問へ進めます。"}`;
    elements.resultCorrect.textContent = `${session.correct} / ${total}問`;
    elements.resultTime.textContent = formatTime(elapsed);
    elements.resultStreak.textContent = `${calculateStreak()}日`;
    elements.retryWrongButton.disabled = wrong.length === 0;
    elements.retryWrongButton.textContent = wrong.length
      ? `間違えた${wrong.length}問だけ解き直す`
      : "間違いなし！";

    elements.resultList.innerHTML = "";
    session.answers.forEach((answer) => {
      const item = document.createElement("article");
      item.className = `result-item ${answer.isCorrect ? "good" : "bad"}`;
      item.innerHTML = `
        <div class="result-item-head">
          <span class="result-mark">${answer.isCorrect ? "○" : "×"}</span>
          <h3></h3>
        </div>
        <p></p>
      `;
      item.querySelector("h3").textContent = answer.question.question;
      const detail = item.querySelector("p");
      detail.innerHTML = answer.isCorrect
        ? `<strong>${SUBJECTS[answer.question.subject].name}・${answer.question.unit}</strong><br>`
        : `<strong>あなたの答え：</strong> ${escapeHtml(answer.selected)}<br><strong>正解：</strong> ${escapeHtml(answer.question.correct)}<br>`;
      detail.append(document.createTextNode(answer.question.explanation));
      elements.resultList.appendChild(item);
    });

    renderHome();
    showView(elements.resultView);
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function quitQuiz() {
    if (!session) return;
    if (session.answers.length > 0 && session.answers.length < session.questions.length) {
      const shouldQuit = window.confirm("途中でやめますか？解いた問題の記録は保存されています。");
      if (!shouldQuit) return;
    }
    stopTimer();
    session = null;
    renderHome();
    showView(elements.homeView);
  }

  function openModal(modal) {
    modal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeModal(modal) {
    modal.hidden = true;
    if (elements.unitModal.hidden && elements.settingsModal.hidden) {
      document.body.style.overflow = "";
    }
  }

  function encodeProgress() {
    const json = JSON.stringify(state);
    const bytes = new TextEncoder().encode(json);
    let binary = "";
    bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
    return btoa(binary);
  }

  function decodeProgress(code) {
    const binary = atob(code.trim());
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || typeof parsed !== "object" || !parsed.answers || !parsed.days) {
      throw new Error("invalid progress");
    }
    return {
      answers: parsed.answers,
      days: parsed.days,
      createdAt: parsed.createdAt || new Date().toISOString()
    };
  }

  function openSettings() {
    elements.progressCode.value = encodeProgress();
    elements.settingsMessage.textContent = "";
    openModal(elements.settingsModal);
  }

  async function copyProgress() {
    elements.progressCode.value = encodeProgress();
    try {
      await navigator.clipboard.writeText(elements.progressCode.value);
      elements.settingsMessage.textContent = "コピーしました。別の端末の設定で読み込めます。";
    } catch {
      elements.progressCode.select();
      elements.settingsMessage.textContent = "コードを選択しました。長押ししてコピーしてください。";
    }
  }

  function importProgress() {
    try {
      const imported = decodeProgress(elements.progressCode.value);
      const shouldImport = window.confirm("現在の学習記録を、読み込んだ記録に置き換えますか？");
      if (!shouldImport) return;
      state = imported;
      saveState();
      renderHome();
      elements.settingsMessage.textContent = "学習記録を読み込みました。";
      showToast("学習記録を読み込みました");
    } catch {
      elements.settingsMessage.textContent = "コードを読み込めませんでした。コピー漏れがないか確認してください。";
    }
  }

  function resetProgress() {
    const shouldReset = window.confirm("学習記録をすべて消しますか？この操作は戻せません。");
    if (!shouldReset) return;
    state = emptyState();
    saveState();
    renderHome();
    elements.progressCode.value = encodeProgress();
    elements.settingsMessage.textContent = "学習記録をリセットしました。";
    showToast("学習記録をリセットしました");
  }

  function showToast(message) {
    elements.toast.textContent = message;
    elements.toast.classList.add("show");
    window.clearTimeout(toastId);
    toastId = window.setTimeout(() => elements.toast.classList.remove("show"), 2600);
  }

  elements.todayButton.addEventListener("click", () => {
    startQuiz({ type: "today", title: "今日の10問" });
  });
  elements.reviewButton.addEventListener("click", () => {
    startQuiz({ type: "review", title: "間違い・復習" });
  });
  elements.mixButton.addEventListener("click", () => {
    startQuiz({ type: "mix", title: "5教科ミックス25問" });
  });
  elements.nextButton.addEventListener("click", nextQuestion);
  elements.quitButton.addEventListener("click", quitQuiz);
  elements.brandButton.addEventListener("click", () => {
    if (elements.quizView.classList.contains("active")) {
      quitQuiz();
    } else {
      renderHome();
      showView(elements.homeView);
    }
  });
  elements.resultHomeButton.addEventListener("click", () => {
    session = null;
    renderHome();
    showView(elements.homeView);
  });
  elements.retryWrongButton.addEventListener("click", () => {
    if (!session) return;
    const ids = session.answers.filter((answer) => !answer.isCorrect).map((answer) => answer.question.id);
    if (ids.length) startQuiz({ type: "custom", ids, title: "間違いの解き直し" });
  });
  elements.retrySameButton.addEventListener("click", () => {
    if (session) startQuiz(session.config);
  });

  elements.closeUnitButton.addEventListener("click", () => closeModal(elements.unitModal));
  elements.settingsButton.addEventListener("click", openSettings);
  elements.closeSettingsButton.addEventListener("click", () => closeModal(elements.settingsModal));
  elements.copyProgressButton.addEventListener("click", copyProgress);
  elements.importProgressButton.addEventListener("click", importProgress);
  elements.resetButton.addEventListener("click", resetProgress);

  [elements.unitModal, elements.settingsModal].forEach((modal) => {
    modal.addEventListener("click", (event) => {
      if (event.target === modal) closeModal(modal);
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeModal(elements.unitModal);
      closeModal(elements.settingsModal);
      return;
    }
    if (!elements.quizView.classList.contains("active") || !session) return;
    if (!session.answered && ["1", "2", "3", "4"].includes(event.key)) {
      const button = elements.choices.children[Number(event.key) - 1];
      if (button) button.click();
    } else if (session.answered && event.key === "Enter") {
      event.preventDefault();
      nextQuestion();
    }
  });

  renderHome();

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }

  // 公開後に新しい版が出たら、ホーム表示中だけ自動で読み直します。
  if (location.protocol.startsWith("http")) {
    fetch(`version.json?t=${Date.now()}`, { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (!data?.version || data.version === VERSION) return;
        const reloadKey = `zero-study-reloaded-${data.version}`;
        if (sessionStorage.getItem(reloadKey)) return;
        sessionStorage.setItem(reloadKey, "1");
        if (elements.homeView.classList.contains("active")) location.reload();
      })
      .catch(() => {});
  }
})();
