'use strict';

(function () {
  const byId = (id) => document.getElementById(id);
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  };
  const clear = (node) => {
    while (node.firstChild) node.removeChild(node.firstChild);
  };

  const app = {
    guide: null,
    cases: [],
    quiz: [],
    activeCase: 0,
    stage: 0,
    maxStage: 0,
    standardSegments: [],
    cotSegments: [],
    playing: false,
    timer: null,
    caseButtons: [],
  };

  const categoryLabels = {
    arithmetic: '算术样例 · 规则模拟',
    commonsense: '常识样例 · 规则模拟',
  };

  const quizState = {
    answers: new Map(),
  };

  async function loadJson(path) {
    const response = await fetch(path, { cache: 'no-store' });
    if (!response.ok) throw new Error(`数据加载失败：${path}`);
    return response.json();
  }

  function hideDataError() {
    const node = byId('dataError');
    if (node) node.hidden = true;
  }

  function showDataError() {
    const node = byId('dataError');
    if (node) {
      node.textContent = '页面数据加载失败。请通过本地静态服务器打开本页（在 interactive_guide 目录运行 python -m http.server 8000），不要直接双击 index.html。';
      node.hidden = false;
    }
    const disclaimer = byId('labDisclaimer');
    if (disclaimer) {
      disclaimer.textContent = '交互数据未加载；请先通过本地静态服务器打开本页。';
    }
  }

  function renderHero(guide) {
    const meta = guide.meta || {};
    const summary = byId('heroSummary');
    if (summary && meta.summary) summary.textContent = meta.summary;
    const authors = byId('heroAuthors');
    if (authors && Array.isArray(meta.authors)) authors.textContent = meta.authors.join(' · ');
    const note = byId('heroNote');
    if (note) note.textContent = `${meta.disclaimer || ''} ${meta.usage || ''}`.trim();
  }

  function renderReadingNav(items) {
    const container = byId('readingNav');
    if (!container) return;
    clear(container);
    (items || []).forEach((item) => {
      const link = make('a', 'reading-card');
      link.href = item.href;
      link.append(
        make('span', 'reading-no', item.kicker),
        make('strong', 'reading-title', item.title),
        make('span', 'reading-text', item.text),
      );
      container.append(link);
    });
  }

  function renderStats(stats) {
    const container = byId('stats');
    if (!container) return;
    clear(container);
    (stats || []).forEach((item) => {
      const card = make('article', 'stat-card');
      card.append(
        make('span', 'stat-value', item.value),
        make('span', 'stat-label', item.label),
        make('span', 'stat-detail', item.detail),
      );
      container.append(card);
    });
  }

  function renderProject(project) {
    const container = byId('projectStrip');
    if (!container) return;
    clear(container);
    const copy = make('div', 'lab-project-copy');
    copy.append(
      make('p', 'kicker', 'PROJECT SNAPSHOT'),
      make('strong', '', project.title),
      make('p', '', project.note),
    );
    const stats = make('div', 'project-stats');
    (project.stats || []).forEach((item) => {
      const stat = make('div', 'project-stat');
      stat.append(make('strong', '', item.value), make('span', '', item.label));
      stats.append(stat);
    });
    const tools = make('div', 'project-tools');
    (project.tools || []).forEach((tool) => tools.append(make('span', '', tool)));
    container.append(copy, stats, tools);
  }

  function renderLimits(items) {
    const container = byId('limitsGrid');
    if (!container) return;
    clear(container);
    (items || []).forEach((item) => {
      const card = make('article', 'limit-card');
      card.append(
        make('span', 'limit-metric', item.metric),
        make('h3', '', item.title),
        make('p', '', item.body),
      );
      container.append(card);
    });
  }

  function renderSpread(spread) {
    const flow = byId('spreadFlow');
    if (flow) {
      clear(flow);
      (spread.flow || []).forEach((step) => flow.append(make('li', '', step)));
    }
    const modes = byId('spreadModes');
    if (modes) {
      clear(modes);
      (spread.modes || []).forEach((item) => {
        const card = make('article', 'spread-mode');
        card.append(make('span', 'spread-index', item.index), make('h3', '', item.title), make('p', '', item.body));
        const chips = make('div', 'check-chips');
        (item.checks || []).forEach((check) => chips.append(make('span', 'check-chip', check)));
        card.append(chips);
        modes.append(card);
      });
    }
    const principles = byId('spreadPrinciples');
    if (principles) {
      clear(principles);
      (spread.principles || []).forEach((item) => {
        const card = make('article', 'principle-card');
        card.append(make('h3', '', item.title), make('p', '', item.body));
        principles.append(card);
      });
    }
    const challenges = byId('spreadChallenges');
    if (challenges) {
      clear(challenges);
      (spread.challenges || []).forEach((item) => {
        const card = make('article', 'challenge-card');
        card.append(make('span', 'challenge-tag', item.tag), make('h3', '', item.title), make('p', '', item.body));
        challenges.append(card);
      });
    }
    const metrics = byId('metricChips');
    if (metrics) {
      clear(metrics);
      (spread.metrics || []).forEach((item) => metrics.append(make('span', 'metric-chip', item)));
    }
  }

  function updateQuizScore() {
    const score = byId('quizScore');
    if (!score) return;
    const total = app.quiz.length;
    const answered = quizState.answers.size;
    const correct = Array.from(quizState.answers.values()).filter(Boolean).length;
    score.textContent = `已答 ${answered} / ${total} · 答对 ${correct}`;
  }

  function renderQuiz() {
    const list = byId('quizList');
    if (!list) return;
    clear(list);
    quizState.answers = new Map();
    const total = app.quiz.length;
    app.quiz.forEach((item, quizIndex) => {
      const isLastOdd = total % 2 === 1 && quizIndex === total - 1;
      const card = make('article', `quiz-card${isLastOdd ? ' is-wide' : ''}`);
      const question = make('h3', 'quiz-question', item.question);
      const questionId = `quiz-question-${quizIndex}`;
      question.id = questionId;
      const options = make('div', 'quiz-options');
      options.setAttribute('role', 'group');
      options.setAttribute('aria-labelledby', questionId);
      const buttons = [];
      item.options.forEach((optionLabel, optionIndex) => {
        const button = make('button', 'quiz-option', `${String.fromCharCode(65 + optionIndex)}. ${optionLabel}`);
        button.type = 'button';
        button.addEventListener('click', () => {
          if (quizState.answers.has(quizIndex)) return;
          const correct = optionIndex === item.answerIndex;
          quizState.answers.set(quizIndex, correct);
          buttons.forEach((candidate, index) => {
            candidate.disabled = true;
            if (index === item.answerIndex) candidate.classList.add('is-correct');
          });
          if (!correct) button.classList.add('is-wrong');
          feedback.hidden = false;
          feedback.textContent = correct ? '回答正确。' : '回答不正确。';
          feedback.classList.toggle('is-correct', correct);
          feedback.classList.toggle('is-wrong', !correct);
          explain.hidden = false;
          updateQuizScore();
        });
        buttons.push(button);
        options.append(button);
      });
      const feedback = make('p', 'quiz-feedback');
      feedback.hidden = true;
      feedback.setAttribute('role', 'status');
      feedback.setAttribute('aria-live', 'polite');
      const explain = make('p', 'quiz-explain', item.explanation);
      explain.hidden = true;
      card.append(
        make('div', 'quiz-number', `Q${quizIndex + 1} / ${total}`),
        question,
        options,
        feedback,
        explain,
      );
      list.append(card);
    });
    updateQuizScore();
  }

  function renderReferences(references, meta) {
    const container = byId('referenceGrid');
    if (container) {
      clear(container);
      (references || []).forEach((item) => {
        const card = make('article', 'reference-card');
        card.append(make('span', 'ref-label', item.label), make('h3', '', item.title), make('p', '', item.detail));
        if (item.url) {
          const link = make('a', '', item.url);
          link.href = item.url;
          link.target = '_blank';
          link.rel = 'noreferrer';
          card.append(link);
        }
        container.append(card);
      });
    }
    const note = byId('sourceNote');
    if (note && meta && meta.sourceNote) note.textContent = meta.sourceNote;
  }

  function renderFooter(guide) {
    const meta = guide.meta || {};
    const metaNode = byId('footerMeta');
    if (metaNode) metaNode.textContent = `${meta.assignment || ''} · ${meta.venue || ''} · 页面生成 ${meta.generatedAt || ''}`;
    const usage = byId('footerUsage');
    if (usage) usage.textContent = `用途：${meta.usage || ''}`;
    const disclaimer = byId('footerDisclaimer');
    if (disclaimer) disclaimer.textContent = `声明：${meta.disclaimer || ''} 数据来源：${meta.sourceNote || ''}`;
    const labDisclaimer = byId('labDisclaimer');
    if (labDisclaimer) {
      labDisclaimer.textContent = `真实性边界：${meta.disclaimer || ''} 本页的 Standard 2/5 与 CoT 5/5 来自五个自建样例的规则演示；standard shortcut 与 CoT 步骤均为人工编写；zero-shot 与 few-shot 共用同一链执行器，只改变 prompt 标签。`;
    }
  }

  function segmentTrace(method) {
    return Array.isArray(method.trace) ? method.trace : [];
  }

  function createCaseTabs() {
    const container = byId('caseTabs');
    if (!container) return;
    clear(container);
    app.caseButtons = [];
    app.cases.forEach((item, index) => {
      const button = make('button', 'case-tab');
      button.type = 'button';
      button.setAttribute('aria-pressed', index === app.activeCase ? 'true' : 'false');
      button.append(
        make('span', 'case-tab-no', String(index + 1).padStart(2, '0')),
        (() => {
          const body = make('span', 'case-tab-body');
          body.append(make('strong', '', item.shortTitle), make('small', '', item.tagline));
          return body;
        })(),
      );
      button.addEventListener('click', () => selectCase(index));
      button.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        const direction = event.key === 'ArrowRight' ? 1 : -1;
        const nextIndex = (index + direction + app.cases.length) % app.cases.length;
        selectCase(nextIndex);
        if (app.caseButtons[nextIndex]) app.caseButtons[nextIndex].focus();
      });
      app.caseButtons.push(button);
      container.append(button);
    });
  }

  function selectCase(index) {
    stopAuto();
    app.activeCase = index;
    app.stage = 0;
    const item = app.cases[index];
    app.standardSegments = segmentTrace(item.standard);
    app.cotSegments = segmentTrace(item.cot);
    app.maxStage = Math.max(app.standardSegments.length, app.cotSegments.length);
    app.caseButtons.forEach((button, buttonIndex) => {
      button.setAttribute('aria-pressed', buttonIndex === index ? 'true' : 'false');
    });
    const kicker = byId('caseKicker');
    if (kicker) kicker.textContent = `CASE ${index + 1} / ${app.cases.length}`;
    const category = byId('caseCategory');
    if (category) category.textContent = categoryLabels[item.category] || item.category;
    const question = byId('caseQuestion');
    if (question) question.textContent = item.question;
    updateLab();
  }

  function renderTrace(container, segments, stage, emptyText) {
    clear(container);
    if (stage === 0) {
      container.append(make('li', 'trace-empty', emptyText));
      return;
    }
    const count = Math.min(stage, segments.length);
    for (let index = 0; index < count; index += 1) {
      const segment = segments[index];
      const item = make('li', `trace-item is-${segment.kind || 'reasoning'}`);
      item.append(make('span', 'step-label', segment.label));
      item.append(make('p', 'trace-text', segment.text));
      container.append(item);
    }
    const scroll = container.closest('.trace-scroll');
    if (scroll) scroll.scrollTop = scroll.scrollHeight;
  }

  function methodState(total, stage) {
    if (stage === 0) return '未开始';
    if (stage >= total) return '轨迹结束';
    return '进行中';
  }

  function renderSummary() {
    const container = byId('caseSummary');
    if (!container) return;
    if (app.stage < app.maxStage) {
      container.hidden = true;
      clear(container);
      return;
    }
    const item = app.cases[app.activeCase];
    const standard = item.standard;
    const cot = item.cot;
    container.hidden = false;
    clear(container);
    container.append(make('h3', '', '结果与来源'));
    const top = make('div', 'summary-top');
    top.append(
      make('span', 'summary-badge is-neutral', `预期答案：${item.expectedDisplay}`),
      make('span', `summary-badge${standard.correct ? '' : ' is-wrong'}`, `Standard：${standard.correct ? '正确' : '错误'}`),
      make('span', `summary-badge${cot.correct ? '' : ' is-wrong'}`, `CoT（规则模拟）：${cot.correct ? '正确' : '错误'}`),
    );
    container.append(top);
    const grid = make('div', 'summary-grid');
    const cells = [
      ['Standard 终答', standard.finalAnswer],
      ['CoT 终答', cot.finalAnswer],
      ['Standard 显式推理', `${standard.reasoningSteps} 步 · ${standard.estimatedTokens} token 估算`],
      ['CoT 显式推理', `${cot.reasoningSteps} 步 · ${cot.estimatedTokens} token 估算`],
    ];
    cells.forEach(([label, value]) => {
      const cell = make('div', 'summary-cell');
      cell.append(make('span', '', label), make('strong', '', value));
      grid.append(cell);
    });
    container.append(grid);
    container.append(
      make('p', 'summary-source', `依据：${item.source}`),
      make('p', 'summary-why', `设计意图：${item.why}`),
    );
  }

  function updateAutoButton() {
    const button = byId('autoPlay');
    if (!button) return;
    button.setAttribute('aria-pressed', app.playing ? 'true' : 'false');
    button.textContent = app.playing ? '暂停' : '自动播放';
  }

  function stopAuto() {
    if (app.timer) {
      window.clearInterval(app.timer);
      app.timer = null;
    }
    app.playing = false;
    updateAutoButton();
  }

  function updateLab() {
    const standardTrace = byId('standardTrace');
    const cotTrace = byId('cotTrace');
    if (!standardTrace || !cotTrace) return;
    const standardCount = Math.min(app.stage, app.standardSegments.length);
    const cotCount = Math.min(app.stage, app.cotSegments.length);
    renderTrace(standardTrace, app.standardSegments, app.stage, '点击“下一步”，查看 Standard 的最终答案。');
    renderTrace(cotTrace, app.cotSegments, app.stage, '点击“下一步”，从第一个推理步骤开始。');
    const standardState = byId('standardState');
    if (standardState) standardState.textContent = methodState(app.standardSegments.length, app.stage);
    const cotState = byId('cotState');
    if (cotState) cotState.textContent = methodState(app.cotSegments.length, app.stage);
    const progress = byId('progressText');
    if (progress) progress.textContent = `Standard ${standardCount} / ${app.standardSegments.length} · CoT ${cotCount} / ${app.cotSegments.length}`;
    const next = byId('nextStep');
    const prev = byId('prevStep');
    const reset = byId('resetStep');
    const auto = byId('autoPlay');
    if (next) next.disabled = app.stage >= app.maxStage;
    if (prev) prev.disabled = app.stage === 0;
    if (reset) reset.disabled = app.stage === 0;
    if (auto) auto.disabled = app.maxStage === 0;
    renderSummary();
    updateAutoButton();
  }

  function startAuto() {
    if (app.stage >= app.maxStage) {
      app.stage = 0;
      updateLab();
    }
    if (app.playing) return;
    app.playing = true;
    updateAutoButton();
    app.timer = window.setInterval(() => {
      if (app.stage >= app.maxStage) {
        stopAuto();
        updateLab();
        return;
      }
      app.stage += 1;
      updateLab();
      if (app.stage >= app.maxStage) {
        stopAuto();
        updateLab();
      }
    }, 1200);
    updateLab();
  }

  function initLab(casesData) {
    app.cases = Array.isArray(casesData.cases) ? casesData.cases : [];
    if (!app.cases.length) throw new Error('没有可用的交互样例');
    createCaseTabs();
    selectCase(0);
    const next = byId('nextStep');
    const prev = byId('prevStep');
    const reset = byId('resetStep');
    const auto = byId('autoPlay');
    if (next) {
      next.addEventListener('click', () => {
        stopAuto();
        if (app.stage < app.maxStage) {
          app.stage += 1;
          updateLab();
        }
      });
    }
    if (prev) {
      prev.addEventListener('click', () => {
        stopAuto();
        if (app.stage > 0) {
          app.stage -= 1;
          updateLab();
        }
      });
    }
    if (reset) {
      reset.addEventListener('click', () => {
        stopAuto();
        app.stage = 0;
        updateLab();
      });
    }
    if (auto) {
      auto.addEventListener('click', () => {
        if (app.playing) {
          stopAuto();
          updateLab();
        } else {
          startAuto();
        }
      });
    }
  }

  function initGuide(guide) {
    app.guide = guide;
    app.quiz = Array.isArray(guide.quiz) ? guide.quiz : [];
    renderHero(guide);
    renderReadingNav(guide.readingNav);
    renderStats(guide.stats);
    renderProject(guide.project);
    renderLimits(guide.limitations);
    renderSpread(guide.spread);
    renderReferences(guide.references, guide.meta);
    renderFooter(guide);
    renderQuiz();
    primaryScroll();
  }

  function primaryScroll() {
    const header = byId('siteHeader');
    if (!header) return;
    const update = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
    window.addEventListener('scroll', update, { passive: true });
    update();
  }

  async function boot() {
    try {
      const [guide, cases] = await Promise.all([
        loadJson('data/guide.json'),
        loadJson('data/cases.json'),
      ]);
      initGuide(guide);
      initLab(cases);
      hideDataError();
    } catch (error) {
      showDataError();
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const resetQuiz = byId('resetQuiz');
    if (resetQuiz) {
      resetQuiz.addEventListener('click', () => {
        quizState.answers = new Map();
        renderQuiz();
      });
    }
    boot();
  });
})();
