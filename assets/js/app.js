document.documentElement.classList.add('js');

(() => {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* Reading progress and active chapter */
  const progressBar = document.getElementById('progressBar');
  const backToTopButton = document.getElementById('backToTop');
  const chapterLinks = Array.from(document.querySelectorAll('.chapter-nav a'));
  const sideRailLinks = Array.from(document.querySelectorAll('.side-rail a'));
  const chapterNav = document.querySelector('.chapter-nav');
  const parallaxItems = Array.from(document.querySelectorAll('[data-parallax]'));
  const watchedSections = chapterLinks
    .map((link) => document.querySelector(link.getAttribute('href')))
    .filter(Boolean);

  let scrollTicking = false;
  let lastActiveChapter = '';

  function updateParallax() {
    if (reduceMotion || !parallaxItems.length) return;
    const viewportHeight = window.innerHeight || 1;
    parallaxItems.forEach((element) => {
      if (element.closest('.closing-band') && viewportHeight < 700) return;
      const rect = element.getBoundingClientRect();
      const relative = ((rect.top + rect.height / 2) - viewportHeight / 2) / viewportHeight;
      const clamped = Math.max(-1, Math.min(1, relative));
      const strength = element.classList.contains('hero-media') ? 16 : 24;
      element.style.setProperty('--parallax-y', `${(clamped * strength).toFixed(1)}px`);
    });
  }

  function updateScrollUI() {
    const root = document.documentElement;
    const scrollable = root.scrollHeight - window.innerHeight;
    const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
    if (progressBar) {
      progressBar.style.width = `${(ratio * 100).toFixed(2)}%`;
    }

    let activeId = '';
    watchedSections.forEach((section) => {
      if (section.getBoundingClientRect().top <= 180) {
        activeId = section.id;
      }
    });

    chapterLinks.forEach((link) => {
      link.classList.toggle('is-current', link.getAttribute('href') === `#${activeId}`);
    });
    sideRailLinks.forEach((link) => {
      link.classList.toggle('is-current', link.getAttribute('href') === `#${activeId}`);
    });

    if (activeId && activeId !== lastActiveChapter && chapterNav) {
      lastActiveChapter = activeId;
      const activeLink = chapterLinks.find((link) => link.getAttribute('href') === `#${activeId}`);
      if (activeLink) {
        const navRect = chapterNav.getBoundingClientRect();
        const linkRect = activeLink.getBoundingClientRect();
        if (linkRect.left < navRect.left || linkRect.right > navRect.right) {
          const targetLeft = chapterNav.scrollLeft
            + (linkRect.left - navRect.left)
            - (navRect.width - linkRect.width) / 2;
          chapterNav.scrollTo({
            left: Math.max(0, targetLeft),
            behavior: reduceMotion ? 'auto' : 'smooth'
          });
        }
      }
    } else if (!activeId) {
      lastActiveChapter = '';
    }

    document.body.dataset.chapter = activeId || 'opening';
    if (backToTopButton) {
      backToTopButton.classList.toggle('is-visible', window.scrollY > 900);
    }
    updateParallax();
    scrollTicking = false;
  }

  function requestScrollUpdate() {
    if (!scrollTicking) {
      scrollTicking = true;
      window.requestAnimationFrame(updateScrollUI);
    }
  }

  window.addEventListener('scroll', requestScrollUpdate, { passive: true });
  window.addEventListener('resize', requestScrollUpdate);
  updateScrollUI();

  window.setTimeout(() => document.body.classList.add('is-loaded'), 80);
  window.setTimeout(() => document.body.classList.add('is-load-settled'), 2200);

  if (backToTopButton) {
    backToTopButton.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    });
  }

  /* Scroll-focused narrative paragraphs */
  const focusLines = Array.from(document.querySelectorAll(
    '.scene-copy > p:not(.eyebrow), .prose-grid p, .people-essay > p:not(.eyebrow), .counter-evidence p'
  ));
  focusLines.forEach((paragraph) => paragraph.setAttribute('data-focus-line', ''));

  if ('IntersectionObserver' in window && !reduceMotion) {
    const focusObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        entry.target.classList.toggle('is-focus', entry.isIntersecting);
      });
    }, {
      rootMargin: '-18% 0px -18% 0px',
      threshold: 0.35
    });
    focusLines.forEach((paragraph) => focusObserver.observe(paragraph));
  } else {
    focusLines.forEach((paragraph) => paragraph.classList.add('is-focus'));
  }

  /* Clickable coding annotations in the real job sample */
  const decoderToast = document.getElementById('decoderToast');
  let decoderTimer = null;

  function showDecoderMessage(html) {
    if (!decoderToast) return;
    decoderToast.innerHTML = html;
    decoderToast.classList.add('is-visible');
    window.clearTimeout(decoderTimer);
    decoderTimer = window.setTimeout(() => decoderToast.classList.remove('is-visible'), 3800);
  }

  document.addEventListener('click', (event) => {
    const tag = event.target.closest('.entity-tag');
    if (!tag) return;
    const entity = tag.dataset.entity;
    let message = '';
    if (entity === 'ai') {
      message = '<strong>编码：AI 提及 = 1</strong><br>规则：岗位标题、标签或说明中出现 AI、生成式人工智能、LLM、机器学习、ChatGPT、Copilot 或自动化等词。它只说明岗位文本提到相关技术，不等于岗位会消失。';
    } else if (entity === 'automation') {
      message = '<strong>编码：自动化提及 = 1</strong><br>规则：出现 automation、automate、automated 或 workflow automation。该字段单列，不与 AI 提及混为同一指标。';
    } else if (entity === 'years') {
      message = '<strong>编码：写入最低经验年限</strong><br>规则：从岗位说明中提取可识别的年限要求。没有提取到年限的岗位记为“未写明年限”，不能直接理解为“不要求经验”。';
    }
    if (message) showDecoderMessage(message);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const tag = event.target.closest('.entity-tag');
    if (!tag) return;
    event.preventDefault();
    tag.click();
  });

  /* Subtle pointer tilt on job evidence cards */
  if (finePointer && !reduceMotion) {
    document.addEventListener('pointermove', (event) => {
      const card = event.target.closest('.job-card');
      if (!card) return;
      const rect = card.getBoundingClientRect();
      const px = (event.clientX - rect.left) / rect.width - 0.5;
      const py = (event.clientY - rect.top) / rect.height - 0.5;
      card.style.setProperty('--ry', `${(px * 5).toFixed(2)}deg`);
      card.style.setProperty('--rx', `${(-py * 4).toFixed(2)}deg`);
      card.classList.add('is-tilting');
    });
    document.addEventListener('pointerout', (event) => {
      const card = event.target.closest('.job-card');
      if (!card || card.contains(event.relatedTarget)) return;
      card.classList.remove('is-tilting');
      card.style.removeProperty('--rx');
      card.style.removeProperty('--ry');
    });
  }

  /* J / K quietly moves between chapters for keyboard readers */
  document.addEventListener('keydown', (event) => {
    const target = event.target;
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key !== 'j' && event.key !== 'J' && event.key !== 'k' && event.key !== 'K') return;

    const activeIndex = watchedSections.findIndex((section) => section.id === document.body.dataset.chapter);
    const delta = (event.key === 'j' || event.key === 'J') ? 1 : -1;
    const nextIndex = Math.min(watchedSections.length - 1, Math.max(0, activeIndex + delta));
    const nextSection = watchedSections[nextIndex];
    if (nextSection) {
      event.preventDefault();
      nextSection.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }
  });

  /* Scroll reveal and chart entry animations */
  const revealElements = Array.from(document.querySelectorAll('[data-reveal]'));

  function activateVisual(element) {
    if (element.classList.contains('dual-rail')) {
      element.querySelectorAll('.rail-cell[data-filled="true"]').forEach((cell, index) => {
        cell.style.transitionDelay = `${Math.min(index * 11, 660)}ms`;
        window.setTimeout(() => cell.classList.add('is-filled'), reduceMotion ? 0 : 40);
      });
    }
  }

  if ('IntersectionObserver' in window && !reduceMotion) {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        activateVisual(entry.target);
        observer.unobserve(entry.target);
      });
    }, {
      rootMargin: '0px 0px -8% 0px',
      threshold: 0.12
    });

    revealElements.forEach((element) => revealObserver.observe(element));
  } else {
    revealElements.forEach((element) => {
      element.classList.add('is-visible');
      activateVisual(element);
    });
  }

  /* Dual 100-cell proportional rails */
  function buildRail(rowId) {
    const row = document.getElementById(rowId);
    if (!row) return;

    const grid = row.querySelector('.rail-grid');
    const filledCount = Number.parseInt(row.dataset.fill || '0', 10);
    const fragment = document.createDocumentFragment();

    for (let index = 0; index < 100; index += 1) {
      const cell = document.createElement('span');
      cell.className = 'rail-cell';
      cell.setAttribute('aria-hidden', 'true');
      if (index < filledCount) {
        cell.dataset.filled = 'true';
      }
      fragment.appendChild(cell);
    }

    grid.appendChild(fragment);
  }

  buildRail('railExposure');
  buildRail('railCreated');

  /* Exposure and complementarity quadrant map */
  const jobs = [
    {
      id: 'support',
      name: '客服支持',
      group: 'support',
      groupLabel: '事务与支持',
      exposure: 88,
      complement: 24,
      size: 8,
      reason: '标准问答、订单查询和工单分类可被快速自动化；复杂投诉仍需人情判断与现场协商。',
      edge: '过去新人从熟悉话术、处理重复咨询入门，现在这些任务最先被聊天机器人承接。'
    },
    {
      id: 'data-entry',
      name: '数据录入',
      group: 'support',
      groupLabel: '事务与支持',
      exposure: 94,
      complement: 16,
      size: 7,
      reason: '结构化录入与字段核对高度规则化，AI 与自动化流程的组合替代最明显。',
      edge: '新人借录入工作熟悉业务字段的机会被压缩，岗位更快转向异常处理与系统维护。'
    },
    {
      id: 'accounting',
      name: '会计助理',
      group: 'support',
      groupLabel: '事务与支持',
      exposure: 77,
      complement: 32,
      size: 7,
      labelAnchor: 'end',
      labelDx: -22,
      labelDy: 4,
      reason: '票据识别、流水初筛和报表草拟可由模型完成，但责任签字与异常判断仍留给人。',
      edge: '从贴发票、核流水起步的入口减少，岗位要求更早理解内控与合规。'
    },
    {
      id: 'admin',
      name: '行政助理',
      group: 'support',
      groupLabel: '事务与支持',
      exposure: 67,
      complement: 37,
      size: 7,
      labelAnchor: 'end',
      labelDx: -22,
      labelDy: 4,
      reason: '日程、纪要和表格整理可自动化；跨部门协调、现场组织仍具有较高的人类价值。',
      edge: '过去用文书与会务练手的环节减少，新人更早被要求独立协调资源。'
    },
    {
      id: 'junior-dev',
      name: '初级开发',
      group: 'tech',
      groupLabel: '技术',
      exposure: 82,
      complement: 44,
      size: 9,
      labelAnchor: 'start',
      labelDx: 22,
      labelDy: 14,
      reason: '样板代码、单元测试和文档可被生成；业务约束、架构权衡与系统责任无法外包给模型。',
      edge: '过去靠改小 bug、读文档上手，现在需要更早证明能审查和整合 AI 产出。'
    },
    {
      id: 'qa',
      name: '软件测试',
      group: 'tech',
      groupLabel: '技术',
      exposure: 72,
      complement: 49,
      size: 8,
      labelAnchor: 'end',
      labelDx: -22,
      labelDy: 19,
      reason: '用例生成、回归脚本可由 AI 加速，但测试策略、风险边界与复杂环境判断正在升值。',
      edge: '“执行型测试”入口减少，新人需要更早理解质量工程和业务风险。'
    },
    {
      id: 'content-ops',
      name: '内容运营',
      group: 'content',
      groupLabel: '内容与业务',
      exposure: 70,
      complement: 52,
      size: 8,
      labelAnchor: 'start',
      labelDx: 22,
      labelDy: -10,
      reason: '资料搜集、初稿和标题生成自动化；议题判断、采访核验和品牌策略仍依赖人。',
      edge: '过去从写日常推文练手，现在一开始就要对内容判断与业务结果负责。'
    },
    {
      id: 'junior-design',
      name: '初级设计',
      group: 'content',
      groupLabel: '内容与业务',
      exposure: 62,
      complement: 58,
      size: 7,
      reason: '草图、素材变体可由模型批量生成；用户洞察、审美取舍与品牌一致性仍需人。',
      edge: '重复改图减少，作品集更看重问题定义、审美判断和完整交付。'
    },
    {
      id: 'market-analyst',
      name: '市场分析',
      group: 'content',
      groupLabel: '内容与业务',
      exposure: 67,
      complement: 51,
      size: 6,
      labelAnchor: 'end',
      labelDx: -19,
      labelDy: -2,
      reason: '数据摘要与竞品扫描显著提速；假设提出、因果判断和商业取舍仍由人承担。',
      edge: '新人从做表格、做周报起步的机会减少，更快被要求解释数据背后的行动。'
    },
    {
      id: 'product-assistant',
      name: '产品助理',
      group: 'content',
      groupLabel: '内容与业务',
      exposure: 54,
      complement: 66,
      size: 6,
      reason: '需求整理、会议纪要可自动化，但用户访谈、跨团队推进与优先级取舍仍需人。',
      edge: '基础文档工作变少，沟通与决策训练被提前，入行门槛更依赖项目证据。'
    },
    {
      id: 'sales',
      name: '销售顾问',
      group: 'people',
      groupLabel: '人际服务',
      exposure: 42,
      complement: 70,
      size: 5,
      reason: '线索筛选可自动化，建立信任、谈判与复杂方案设计仍需长期的人际能力。',
      edge: '新人从冷启动电话练手的机会可能减少，企业更看重真实客户场景中的判断。'
    },
    {
      id: 'nurse',
      name: '护理师',
      group: 'people',
      groupLabel: '人际服务',
      exposure: 18,
      complement: 90,
      size: 5,
      reason: '高度依赖现场照护、身体协作与情感回应，生成式 AI 的直接替代暴露较低。',
      edge: '入门仍以现场带教为主，受生成式 AI 的直接冲击相对较小，但数字化记录工作会变化。'
    }
  ];

  const jobById = new Map(jobs.map((job) => [job.id, job]));
  const mapSvg = document.getElementById('exposureMap');
  const mapPointsGroup = document.getElementById('mapPoints');
  const filterButtons = Array.from(document.querySelectorAll('.filter-pill'));
  const jobSelect = document.getElementById('jobSelect');
  const pointElements = new Map();
  const labelElements = new Map();
  let activeFilter = 'all';
  let selectedJobId = 'support';

  const plot = {
    left: 72,
    top: 48,
    width: 648,
    height: 408
  };

  function toChartX(value) {
    return plot.left + (value / 100) * plot.width;
  }

  function toChartY(value) {
    return plot.top + (1 - value / 100) * plot.height;
  }

  function getQuadrantLabel(job) {
    if (job.exposure >= 50 && job.complement < 50) return '替代压力区';
    if (job.exposure >= 50 && job.complement >= 50) return '互补协同区';
    if (job.exposure < 50 && job.complement >= 50) return '人际互补区';
    return '低暴露关注区';
  }

  function createSvgElement(tag, attributes = {}) {
    const element = document.createElementNS(SVG_NS, tag);
    Object.entries(attributes).forEach(([key, value]) => {
      element.setAttribute(key, String(value));
    });
    return element;
  }

  function buildExposureMap() {
    if (!mapSvg || !mapPointsGroup) return;

    jobs.forEach((job) => {
      const x = toChartX(job.exposure);
      const y = toChartY(job.complement);
      const radius = 8.5 + job.size * 1.05;

      const circle = createSvgElement('circle', {
        cx: x.toFixed(1),
        cy: y.toFixed(1),
        r: radius.toFixed(1),
        class: `map-point group-${job.group}`,
        tabindex: '0',
        role: 'button',
        'aria-label': `${job.name}，AI暴露程度示意${job.exposure}，人类互补程度示意${job.complement}，点击查看新人任务变化`,
        'data-job': job.id
      });

      const labelAnchor = job.labelAnchor || (job.exposure > 78 ? 'end' : 'start');
      const labelDx = typeof job.labelDx === 'number' ? job.labelDx : (job.exposure > 78 ? -(radius + 5) : (radius + 5));
      const labelDy = typeof job.labelDy === 'number' ? job.labelDy : 4;

      const label = createSvgElement('text', {
        x: (x + labelDx).toFixed(1),
        y: (y + labelDy).toFixed(1),
        class: 'map-label',
        'text-anchor': labelAnchor,
        'data-label': job.id
      });
      label.textContent = job.name;

      circle.addEventListener('click', () => selectJob(job.id));
      circle.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          selectJob(job.id);
        }
      });

      mapPointsGroup.appendChild(circle);
      mapPointsGroup.appendChild(label);
      pointElements.set(job.id, circle);
      labelElements.set(job.id, label);

      const option = document.createElement('option');
      option.value = job.id;
      option.textContent = `${job.name} · ${getQuadrantLabel(job)}`;
      jobSelect.appendChild(option);
    });
  }

  function updateMapDetail(job) {
    const groupNode = document.getElementById('mapJobGroup');
    const titleNode = document.getElementById('mapJobTitle');
    const reasonNode = document.getElementById('mapReason');
    const edgeNode = document.getElementById('mapEdge');
    const exposureBar = document.getElementById('mapExposureBar');
    const complementBar = document.getElementById('mapComplementBar');
    const exposureValue = document.getElementById('mapExposureValue');
    const complementValue = document.getElementById('mapComplementValue');

    if (!groupNode || !titleNode) return;
    groupNode.textContent = `${job.groupLabel} · ${getQuadrantLabel(job)}`;
    titleNode.textContent = job.name;
    reasonNode.textContent = job.reason;
    edgeNode.textContent = job.edge;
    exposureBar.style.width = `${job.exposure}%`;
    complementBar.style.width = `${job.complement}%`;
    exposureValue.textContent = String(job.exposure);
    complementValue.textContent = String(job.complement);
  }

  function refreshMapVisibility() {
    jobs.forEach((job) => {
      const visible = activeFilter === 'all' || job.group === activeFilter;
      pointElements.get(job.id)?.classList.toggle('is-dim', !visible);
      labelElements.get(job.id)?.classList.toggle('is-dim', !visible);
    });
  }

  function selectJob(jobId) {
    const job = jobById.get(jobId);
    if (!job) return;
    selectedJobId = jobId;

    pointElements.forEach((circle, id) => {
      circle.classList.toggle('is-active', id === selectedJobId);
    });
    if (jobSelect) {
      jobSelect.value = selectedJobId;
    }
    updateMapDetail(job);
  }

  function setMapFilter(filter) {
    activeFilter = filter;
    filterButtons.forEach((button) => {
      button.classList.toggle('is-active', button.dataset.filter === filter);
    });
    refreshMapVisibility();

    const selectedJob = jobById.get(selectedJobId);
    if (selectedJob && filter !== 'all' && selectedJob.group !== filter) {
      const firstVisible = jobs.find((job) => job.group === filter);
      if (firstVisible) selectJob(firstVisible.id);
    }
  }

  buildExposureMap();
  refreshMapVisibility();
  selectJob(selectedJobId);

  filterButtons.forEach((button) => {
    button.addEventListener('click', () => setMapFilter(button.dataset.filter || 'all'));
  });

  if (jobSelect) {
    jobSelect.addEventListener('change', () => {
      const job = jobById.get(jobSelect.value);
      if (!job) return;
      if (activeFilter !== 'all' && job.group !== activeFilter) {
        setMapFilter('all');
      }
      selectJob(job.id);
    });
  }

  /* Entry ladder before/now toggle */
  const ladderSection = document.getElementById('ladder');
  const ladderButtons = Array.from(document.querySelectorAll('[data-ladder-view]'));

  function setLadderView(view) {
    if (!ladderSection) return;
    const isNow = view === 'now';
    ladderSection.classList.toggle('is-now', isNow);
    ladderSection.classList.toggle('is-before', !isNow);
    ladderButtons.forEach((button) => {
      const active = button.dataset.ladderView === view;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  ladderButtons.forEach((button) => {
    button.addEventListener('click', () => setLadderView(button.dataset.ladderView || 'before'));
  });

  /* Task re-engineering role tabs */
  const roleData = {
    support: {
      name: '客服支持',
      oldTasks: ['背诵产品话术', '回复标准咨询', '查询订单进度', '录入与分派工单'],
      aiTasks: ['标准问答', '订单查询', '工单分类', '话术草拟'],
      humanTasks: ['识别情绪与例外', '处理投诉与协商', '跨部门解决复杂问题'],
      newRole: '服务体验运营',
      description: '不再只“接咨询”，而是设计服务流程、训练和质检 AI、从对话数据中发现问题。',
      skills: ['情绪洞察', '流程设计', 'AI 质检', '数据分析'],
      note: '新人入口变化：过去从背诵话术、接简单咨询开始；现在一开始就要理解例外、流程与 AI 的边界。'
    },
    operations: {
      name: '内容运营',
      oldTasks: ['整理素材与资料', '撰写日常推文', '制作标题与摘要', '统计阅读数据'],
      aiTasks: ['资料检索', '初稿撰写', '标题备选', '数据日报'],
      humanTasks: ['判断议题价值', '建立内容策略', '完成采访与核验'],
      newRole: 'AI 内容策划 / 增长运营',
      description: '不再只“追产量”，而是定义议题、验证事实、设计内容实验，并对用户和业务结果负责。',
      skills: ['问题定义', '事实核验', '创意判断', '增长实验'],
      note: '新人入口变化：过去从整理素材、写日常推文开始；现在更早要求证明内容判断与结果意识。'
    },
    dev: {
      name: '初级开发',
      oldTasks: ['修改小 bug', '补写单元测试', '整理接口文档', '复现简单问题'],
      aiTasks: ['样板代码', '单元测试', '文档整理', '简单缺陷修复'],
      humanTasks: ['理解业务约束', '架构与安全权衡', '系统排障与责任'],
      newRole: 'AI 辅助全栈工程师',
      description: '不再只“写代码”，而是拆解需求、审查模型产出、整合系统并理解代码为何这样运行。',
      skills: ['系统设计', '代码审查', '需求拆解', '跨域协作'],
      note: '新人入口变化：过去靠改小 bug、读文档上手；现在需要更早证明能审查和整合 AI 产出。'
    }
  };

  const roleTabs = Array.from(document.querySelectorAll('.role-tab'));
  const roleStage = document.getElementById('roleStage');
  const workflowNote = document.getElementById('workflowNote');
  let roleSwapTimer = null;

  function buildRoleMarkup(role) {
    return `
      <section class="workflow-column old">
        <span class="workflow-label">过去交给新人</span>
        <h3>${role.name}</h3>
        <div class="task-stack">
          ${role.oldTasks.map((task) => `<span>${task}</span>`).join('')}
        </div>
      </section>
      <div class="workflow-arrow" aria-hidden="true">→</div>
      <section class="workflow-column split">
        <span class="workflow-label">任务重新分配</span>
        <div class="task-split">
          <div>
            <h4>AI 接手</h4>
            <p>${role.aiTasks.join(' · ')}</p>
          </div>
          <div>
            <h4>人类留下</h4>
            <p>${role.humanTasks.join(' · ')}</p>
          </div>
        </div>
      </section>
      <div class="workflow-arrow" aria-hidden="true">→</div>
      <section class="workflow-column new">
        <span class="workflow-label">重组后的复合岗</span>
        <h3>${role.newRole}</h3>
        <p class="new-role-desc">${role.description}</p>
        <div class="skill-chips">
          ${role.skills.map((skill) => `<span>${skill}</span>`).join('')}
        </div>
      </section>
    `;
  }

  function renderRole(roleKey, immediate = false) {
    const role = roleData[roleKey];
    if (!role || !roleStage) return;

    roleTabs.forEach((tab) => {
      const active = tab.dataset.role === roleKey;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });

    if (workflowNote) {
      workflowNote.textContent = role.note;
    }

    if (roleSwapTimer) {
      window.clearTimeout(roleSwapTimer);
    }

    if (immediate || reduceMotion) {
      roleStage.innerHTML = buildRoleMarkup(role);
      roleStage.classList.remove('is-swapping');
      return;
    }

    roleStage.classList.add('is-swapping');
    roleSwapTimer = window.setTimeout(() => {
      roleStage.innerHTML = buildRoleMarkup(role);
      roleStage.classList.remove('is-swapping');
    }, 160);
  }

  renderRole('support', true);
  roleTabs.forEach((tab) => {
    tab.addEventListener('click', () => renderRole(tab.dataset.role || 'support'));
  });

  /* WEF 100-person dot grid */
  const hundredGrid = document.getElementById('hundredGrid');

  function buildHundredGrid() {
    if (!hundredGrid) return;

    const categories = {
      up: { count: 29, label: '可在现有岗位升级技能' },
      move: { count: 19, label: '升级后可在组织内部转岗' },
      risk: { count: 11, label: '可能得不到所需培训' },
      ok: { count: 41, label: '其余，预计无需新增培训' }
    };
    const order = ['up', 'ok', 'move', 'ok', 'risk', 'ok'];
    const sequence = [];

    while (sequence.length < 100) {
      let progressed = false;
      order.forEach((key) => {
        if (categories[key].count > 0 && sequence.length < 100) {
          sequence.push(key);
          categories[key].count -= 1;
          progressed = true;
        }
      });
      if (!progressed) break;
    }

    const fragment = document.createDocumentFragment();
    sequence.forEach((key, index) => {
      const dot = document.createElement('span');
      dot.className = `hundred-dot d-${key}`;
      dot.style.transitionDelay = `${Math.min(index * 12, 700)}ms`;
      dot.title = categories[key].label;
      dot.setAttribute('aria-hidden', 'true');
      fragment.appendChild(dot);
    });
    hundredGrid.appendChild(fragment);
  }

  buildHundredGrid();

  /* Evidence coverage matrix */
  const evidenceContent = {
    'where|platform': {
      source: '招聘平台数据',
      title: '收缩集中在哪些任务和岗位？',
      text: '招聘广告可以定位行业、岗位、经验要求与发布变化，是观察结构性收缩的第一手材料；但招聘广告减少不等同于实际岗位消失。',
      status: '证据状态：可直接回答结构与数量变化'
    },
    'where|index': {
      source: '指数模型',
      title: '收缩集中在哪些任务和岗位？',
      text: 'CEISD、NSD 等指数帮助识别高暴露任务与岗位，但指数赋值依赖模型对“可自动化程度”的判断，存在测量误差。',
      status: '证据状态：提供岗位暴露度参照'
    },
    'where|org': {
      source: '企业与高校访谈',
      title: '收缩集中在哪些任务和岗位？',
      text: 'HR 能解释哪些任务被系统接手、岗位如何重排；高校教师可补充人才供给端观察。访谈能解释“为什么”，但样本不能代表总体比例。',
      status: '证据状态：解释变化的内部机制'
    },
    'where|youth': {
      source: '青年访谈',
      title: '收缩集中在哪些任务和岗位？',
      text: '青年求职者能说明哪些岗位更难进入、哪些要求突然增加，为统计数据补充体验证据，但无法独立验证总体结构。',
      status: '证据状态：补充个体感受与线索'
    },
    'why|platform': {
      source: '招聘平台数据',
      title: '企业为什么不再设计学习性任务？',
      text: '招聘广告只能显示企业“现在要什么人”，看不到内部培养机制，也无法说明为什么撤掉某类新人任务。',
      status: '证据状态：难以回答企业决策原因'
    },
    'why|index': {
      source: '指数模型',
      title: '企业为什么不再设计学习性任务？',
      text: '暴露指数提示任务被自动化的可能，但不能直接证明企业因此停止带教或改变用人策略。',
      status: '证据状态：提供假设，不构成因果证明'
    },
    'why|org': {
      source: '企业与高校访谈',
      title: '企业为什么不再设计学习性任务？',
      text: '企业 HR 或用人经理可以解释成本、效率、质量控制与培养机制的变化；高校教师补充课程与实习环节如何回应。这是回答“为什么”的核心证据。',
      status: '证据状态：可直接解释企业用人逻辑'
    },
    'why|youth': {
      source: '青年访谈',
      title: '企业为什么不再设计学习性任务？',
      text: '青年求职者的体验可以验证“要求变高”的感受，但需要与企业方叙述交叉印证，避免把个体推断当成企业动机。',
      status: '证据状态：用于交叉印证'
    },
    'moved|platform': {
      source: '招聘平台数据',
      title: '被挤出入门岗的人去了哪里？',
      text: '招聘平台记录的是岗位需求，不追踪求职者后续流动，因此无法回答被挤出者的去向、收入与技能积累。',
      status: '证据状态：无法追踪人的去向'
    },
    'moved|index': {
      source: '指数模型',
      title: '被挤出入门岗的人去了哪里？',
      text: '指数模型测量岗位或任务层面的自动化暴露，不追踪个体流动与职业轨迹。',
      status: '证据状态：无法提供去向信息'
    },
    'moved|org': {
      source: '企业与高校访谈',
      title: '被挤出入门岗的人去了哪里？',
      text: 'HR 可观察到部分招聘、转岗与流失情况，高校可了解毕业生去向样本，但都难以覆盖全部流动路径。',
      status: '证据状态：提供局部机构视角'
    },
    'moved|youth': {
      source: '青年访谈',
      title: '被挤出入门岗的人去了哪里？',
      text: '连续追踪受访青年，可以还原个体在继续求职、升学、灵活就业、转岗之间的选择，以及收入预期和技能积累的变化；但小样本不能推算总体比例。',
      status: '证据状态：个案可答，总体未知'
    }
  };

  const evidenceButtons = Array.from(document.querySelectorAll('.evidence-cell'));
  const evidenceSource = document.getElementById('evidenceSource');
  const evidenceTitle = document.getElementById('evidenceTitle');
  const evidenceText = document.getElementById('evidenceText');
  const evidenceStatus = document.getElementById('evidenceStatus');

  function selectEvidence(button) {
    const key = `${button.dataset.row}|${button.dataset.col}`;
    const item = evidenceContent[key];
    if (!item) return;

    evidenceButtons.forEach((cell) => cell.classList.toggle('is-active', cell === button));
    evidenceSource.textContent = item.source;
    evidenceTitle.textContent = item.title;
    evidenceText.textContent = item.text;
    evidenceStatus.textContent = item.status;
  }

  evidenceButtons.forEach((button) => {
    button.addEventListener('click', () => selectEvidence(button));
  });

  /* Make the default evidence state explicit on load */
  const defaultEvidenceButton = document.querySelector('.evidence-cell.is-active');
  if (defaultEvidenceButton) {
    selectEvidence(defaultEvidenceButton);
  }
})();
