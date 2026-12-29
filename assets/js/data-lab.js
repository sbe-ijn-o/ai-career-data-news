(() => {
  'use strict';

  const COLLECTED_DATE = '2026-12-28';
  const REMOTE_OK_FILE = `data/raw/remoteok_${COLLECTED_DATE}.json`;
  const REMOTIVE_FILES = [
    'software_dev',
    'customer_support',
    'marketing',
    'design',
    'sales',
    'data',
    'finance_legal',
    'hr',
    'product',
    'project_management',
    'qa',
    'writing',
    'business',
    'all_others'
  ].map((category) => `data/raw/remotive_${category}_${COLLECTED_DATE}.json`);

  const ENTRY_TITLE_RE = /\b(entry[- ]level|junior|new grad(?:uate)?|recent grad(?:uate)?|graduate|internship|intern\b|trainee|apprentice|assistant|associate)\b/i;
  const ENTRY_DESC_RE = /\b(entry[- ]level(?: role| position| opportunity)?|new grad(?:uate)?(?: program)?|recent grad(?:uate)?|graduate (?:program|scheme)|no experience (?:required|necessary)|0[-–]1 year|0 to 1 year)\b/i;
  const ENTRY_BLOCK_RE = /\b(senior|director|head of|principal|staff engineer|vice president|\bvp\b|chief|lead)\b/i;
  const SENIOR_TITLE_RE = /\b(senior|staff engineer|principal|lead\b|head of|director|vice president|\bvp\b|chief|architect|manager)\b/i;
  const AI_RE = /\bai\b|artificial intelligence|generative ai|genai|\bllm\b|large language model|machine learning|chatgpt|openai|agentic|copilot/i;
  const AUTOMATION_RE = /\b(automation|automate|automated|workflow automation)\b/i;
  const LEARNING_RE = /\b(mentor(?:ship)?|learning budget|professional development|training program|career growth|growth opportunities|tuition reimbursement|upskill(?:ing)?|l&d)\b/i;

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function plainText(html) {
    if (!html) return '';
    const spacedHtml = String(html)
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ');
    const doc = new DOMParser().parseFromString(spacedHtml, 'text/html');
    return (doc.body.textContent || '')
      .replace(/\u00e2\u0080\u0099|\u00e2\u0080\u0098/g, "'")
      .replace(/\u00e2\u0080\u009c|\u00e2\u0080\u009d/g, '"')
      .replace(/\u00e2\u0080\u0093|\u00e2\u0080\u0094/g, '—')
      .replace(/\u00e2\u0080[\u0080-\u00bf]/g, ' ')
      .replace(/\u00c2/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeToken(value) {
    return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  }

  function extractMinimumYears(description) {
    const text = String(description || '').toLowerCase();
    const patterns = [
      /(?:minimum(?:\s+of)?\s*)?(\d{1,2})\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:professional\s+|relevant\s+|industry\s+|work\s+|hands-on\s+)?experience/gi,
      /(?:requires?|required|need(?:s|ed)?|with|have)\s+(?:at\s+least\s+)?(\d{1,2})\+?\s*(?:years?|yrs?)(?:\s+of)?(?:\s+experience)?/gi,
      /experience\s+(?:of\s+)?(\d{1,2})\+?\s*(?:years?|yrs?)/gi,
      /(\d{1,2})\s*[-–]\s*(\d{1,2})\s*(?:years?|yrs?)(?:\s+of)?(?:\s+experience)?/gi
    ];
    const values = [];
    patterns.forEach((pattern) => {
      let match;
      while ((match = pattern.exec(text)) !== null) {
        for (let group = 1; group < match.length; group += 1) {
          if (match[group] && /^\d+$/.test(match[group])) {
            const value = Number.parseInt(match[group], 10);
            if (value >= 0 && value <= 15) {
              values.push(value);
              break;
            }
          }
        }
      }
    });
    return values.length ? Math.min(...values) : null;
  }

  function isEntrySignal(title, description) {
    if (ENTRY_BLOCK_RE.test(title)) return false;
    return ENTRY_TITLE_RE.test(title) || ENTRY_DESC_RE.test(description);
  }

  function makeExcerpt(description) {
    if (!description) return '';
    if (description.length <= 320) return description;
    const clipAround = (index, length = 160) => {
      let start = Math.max(0, index - 75);
      if (start > 0) {
        const nextSpace = description.indexOf(' ', start);
        if (nextSpace >= 0 && nextSpace < index) start = nextSpace + 1;
      }
      let end = Math.min(description.length, start + length);
      if (end < description.length) {
        const previousSpace = description.lastIndexOf(' ', end);
        if (previousSpace > index) end = previousSpace;
      }
      return description.slice(start, end).trim();
    };
    const aiIndex = description.search(AI_RE);
    const entryIndex = description.search(ENTRY_DESC_RE);
    const yearsIndex = description.search(/\b\d{1,2}\+?\s*(?:years?|yrs?)\b/i);
    if (aiIndex >= 0 && yearsIndex >= 0 && Math.abs(aiIndex - yearsIndex) > 190) {
      return `…${clipAround(aiIndex)} … ${clipAround(yearsIndex)}…`;
    }
    const pivot = aiIndex >= 0 ? aiIndex : (entryIndex >= 0 ? entryIndex : 0);
    const start = Math.max(0, pivot - 90);
    const end = Math.min(description.length, start + 320);
    return `${start > 0 ? '…' : ''}${description.slice(start, end)}${end < description.length ? '…' : ''}`;
  }

  function getRoleFamily(title, category, tags) {
    const text = `${title || ''} ${category || ''} ${tags || ''}`.toLowerCase();
    if (/\b(customer support|customer service|customer success|support specialist|support representative|service representative|client support|help desk)\b/.test(text)) return '客户与运营';
    if (/\b(product manager|product owner|project manager|program manager|scrum master|project coordinator|producer)\b/.test(text)) return '产品与项目';
    if (/\b(designer|design|ux|ui|user experience|user interface|creative|video editor|motion|illustrat|art director|brand)\b/.test(text)) return '设计创意';
    if (/\b(marketing|growth|content|writer|copywriter|seo|social media|communications|editor|community manager|public relations|pr specialist)\b/.test(text)) return '内容与营销';
    if (/\b(sales|account executive|business development|partnership|revenue|commercial|account manager)\b/.test(text)) return '销售与商务';
    if (/\b(recruit|talent|people ops|human resources|hr specialist|hr manager|finance|accounting|accountant|bookkeep|payroll|legal|compliance)\b/.test(text)) return '人力与财务';
    if (/\b(developer|software|frontend|front-end|backend|back-end|full-stack|full stack|devops|site reliability|sre|data engineer|data scientist|machine learning|\bai engineer|qa engineer|quality assurance|security engineer|programmer|architect|mobile engineer|ios|android|web engineer|technical)\b/.test(text)) return '技术研发';
    if (/\b(operations|ops specialist|business operations|assistant|coordinator|administrator|operations analyst|business analyst)\b/.test(text)) return '客户与运营';
    if (/\b(data analyst|business intelligence|analytics)\b/.test(text)) return '技术研发';
    return '其他';
  }

  function normalizeRows(remoteRaw, remotivePayloads) {
    const rows = [];
    let rawRows = remoteRaw.length;
    const remoteRows = remoteRaw.filter((job) => job && job.id != null);

    remoteRows.forEach((job) => {
      const description = plainText(job.description);
      const tags = Array.isArray(job.tags) ? job.tags.join(', ') : '';
      const title = String(job.position || '').trim();
      const company = String(job.company || '').trim();
      const category = Array.isArray(job.tags) && job.tags.length ? String(job.tags[0]) : 'Remote OK';
      const fullText = `${title} ${tags} ${description}`;
      const dedupeKey = `${normalizeToken(title)}|${normalizeToken(company)}`;
      rows.push({
        source: 'Remote OK',
        sourceId: String(job.id),
        title,
        company,
        sourceCategory: category,
        family: getRoleFamily(title, category, tags),
        date: String(job.date || ''),
        location: String(job.location || 'Remote'),
        url: String(job.url || `https://remoteok.com/remote-jobs/${job.slug || ''}`),
        tags,
        descriptionLength: description.length,
        excerpt: makeExcerpt(description),
        ai: AI_RE.test(fullText) ? 1 : 0,
        automation: AUTOMATION_RE.test(fullText) ? 1 : 0,
        entry: isEntrySignal(title, description) ? 1 : 0,
        senior: SENIOR_TITLE_RE.test(title) ? 1 : 0,
        years: extractMinimumYears(description),
        learning: LEARNING_RE.test(fullText) ? 1 : 0,
        dedupeKey
      });
    });

    const remotiveSeen = new Set();
    let remotiveRepeated = 0;
    remotivePayloads.forEach((payload) => {
      const jobs = Array.isArray(payload.jobs) ? payload.jobs : [];
      rawRows += jobs.length;
      jobs.forEach((job) => {
        const sourceId = String(job.id || '');
        if (!sourceId || remotiveSeen.has(sourceId)) {
          if (sourceId) remotiveRepeated += 1;
          return;
        }
        remotiveSeen.add(sourceId);
        const description = plainText(job.description);
        const tags = Array.isArray(job.tags) ? job.tags.join(', ') : '';
        const title = String(job.title || '').trim();
        const company = String(job.company_name || '').trim();
        const category = String(job.category || 'Remotive');
        const fullText = `${title} ${category} ${tags} ${description}`;
        const dedupeKey = `${normalizeToken(title)}|${normalizeToken(company)}`;
        rows.push({
          source: 'Remotive',
          sourceId,
          title,
          company,
          sourceCategory: category,
          family: getRoleFamily(title, category, tags),
          date: String(job.publication_date || ''),
          location: String(job.candidate_required_location || 'Remote'),
          url: String(job.url || ''),
          tags,
          descriptionLength: description.length,
          excerpt: makeExcerpt(description),
          ai: AI_RE.test(fullText) ? 1 : 0,
          automation: AUTOMATION_RE.test(fullText) ? 1 : 0,
          entry: isEntrySignal(title, description) ? 1 : 0,
          senior: SENIOR_TITLE_RE.test(title) ? 1 : 0,
          years: extractMinimumYears(description),
          learning: LEARNING_RE.test(fullText) ? 1 : 0,
          dedupeKey
        });
      });
    });

    const unique = [];
    const seen = new Set();
    let crossSourceDuplicates = 0;
    rows.forEach((row) => {
      if (seen.has(row.dedupeKey)) {
        crossSourceDuplicates += 1;
        return;
      }
      seen.add(row.dedupeKey);
      unique.push(row);
    });

    const valid = unique.filter((row) => row.title && row.company && row.url);
    return {
      rows: valid,
      meta: {
        requests: 1 + remotivePayloads.length,
        rawRows,
        remoteokRows: remoteRows.length,
        remotiveRowsAfterSourceDedupe: remotiveSeen.size,
        remotiveRepeatedRows: remotiveRepeated,
        crossSourceDuplicates,
        invalidRows: unique.length - valid.length,
        finalN: valid.length
      }
    };
  }

  function median(values) {
    const clean = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
    if (!clean.length) return null;
    const mid = Math.floor(clean.length / 2);
    return clean.length % 2 ? clean[mid] : Math.round(((clean[mid - 1] + clean[mid]) / 2) * 10) / 10;
  }

  function pct(count, total) {
    return total ? Math.round((count / total) * 1000) / 10 : 0;
  }

  function aggregateFamily(rows) {
    const groups = new Map();
    rows.forEach((row) => {
      if (!groups.has(row.family)) groups.set(row.family, []);
      groups.get(row.family).push(row);
    });
    return Array.from(groups.entries()).map(([family, items]) => {
      const years = items.map((item) => item.years).filter((value) => value !== null);
      const count = (key) => items.filter((item) => item[key] === 1).length;
      return {
        family,
        n: items.length,
        ai_count: count('ai'),
        ai_rate: pct(count('ai'), items.length),
        automation_count: count('automation'),
        automation_rate: pct(count('automation'), items.length),
        entry_count: count('entry'),
        entry_rate: pct(count('entry'), items.length),
        senior_count: count('senior'),
        senior_rate: pct(count('senior'), items.length),
        learning_count: count('learning'),
        learning_rate: pct(count('learning'), items.length),
        years_known: years.length,
        median_years: median(years)
      };
    }).sort((a, b) => b.n - a.n);
  }

  function aggregateExperience(rows) {
    const yearsRows = rows.filter((row) => row.years !== null);
    const unnamed = rows.length - yearsRows.length;
    const buckets = [
      { key: 'unnamed', label: '未写明年限', n: unnamed },
      { key: 'zero-one', label: '0—1 年', n: yearsRows.filter((row) => row.years <= 1).length },
      { key: 'two-three', label: '2—3 年', n: yearsRows.filter((row) => row.years >= 2 && row.years <= 3).length },
      { key: 'four-five', label: '4—5 年', n: yearsRows.filter((row) => row.years >= 4 && row.years <= 5).length },
      { key: 'six-plus', label: '6 年以上', n: yearsRows.filter((row) => row.years >= 6).length }
    ];
    return buckets.map((bucket) => ({
      ...bucket,
      rate: pct(bucket.n, rows.length)
    }));
  }

  function analyze(remoteRaw, remotivePayloads) {
    const { rows, meta } = normalizeRows(remoteRaw, remotivePayloads);
    const overall = {
      n: rows.length,
      ai_count: rows.filter((row) => row.ai === 1).length,
      ai_rate: pct(rows.filter((row) => row.ai === 1).length, rows.length),
      automation_count: rows.filter((row) => row.automation === 1).length,
      automation_rate: pct(rows.filter((row) => row.automation === 1).length, rows.length),
      entry_count: rows.filter((row) => row.entry === 1).length,
      entry_rate: pct(rows.filter((row) => row.entry === 1).length, rows.length),
      senior_count: rows.filter((row) => row.senior === 1).length,
      senior_rate: pct(rows.filter((row) => row.senior === 1).length, rows.length),
      learning_count: rows.filter((row) => row.learning === 1).length,
      learning_rate: pct(rows.filter((row) => row.learning === 1).length, rows.length),
      years_known_n: rows.filter((row) => row.years !== null).length,
      years_known_rate: pct(rows.filter((row) => row.years !== null).length, rows.length),
      median_years: median(rows.map((row) => row.years))
    };

    const aiRows = rows.filter((row) => row.ai === 1);
    const nonAiRows = rows.filter((row) => row.ai === 0);
    const cross = {
      ai_n: aiRows.length,
      ai_entry_n: aiRows.filter((row) => row.entry === 1).length,
      ai_entry_rate: pct(aiRows.filter((row) => row.entry === 1).length, aiRows.length),
      ai_senior_n: aiRows.filter((row) => row.senior === 1).length,
      ai_senior_rate: pct(aiRows.filter((row) => row.senior === 1).length, aiRows.length),
      non_ai_n: nonAiRows.length,
      non_ai_entry_n: nonAiRows.filter((row) => row.entry === 1).length,
      non_ai_entry_rate: pct(nonAiRows.filter((row) => row.entry === 1).length, nonAiRows.length),
      non_ai_senior_n: nonAiRows.filter((row) => row.senior === 1).length,
      non_ai_senior_rate: pct(nonAiRows.filter((row) => row.senior === 1).length, nonAiRows.length)
    };

    const examples = rows
      .filter((row) => row.ai === 1)
      .sort((a, b) => (b.entry - a.entry) || String(b.date).localeCompare(String(a.date)))
      .slice(0, 8);

    const dates = rows.map((row) => row.date).filter(Boolean).sort();
    return {
      meta: {
        ...meta,
        collectedAt: COLLECTED_DATE,
        dateFrom: dates[0] || '',
        dateTo: dates[dates.length - 1] || ''
      },
      overall,
      families: aggregateFamily(rows),
      experience: aggregateExperience(rows),
      cross,
      examples,
      jobs: rows
    };
  }

  function resolvePath(object, path) {
    return path.split('.').reduce((value, key) => (value == null ? undefined : value[key]), object);
  }

  function formatBinding(key, value) {
    if (typeof value !== 'number') return String(value ?? '—');
    if (key.endsWith('_rate') || key.endsWith('Rate')) return `${value.toFixed(1)}%`;
    if (Number.isInteger(value)) return value.toLocaleString('zh-CN');
    return value.toFixed(1);
  }

  function applyBindings(data) {
    const nodes = Array.from(document.querySelectorAll('[data-bind]'));
    const bindingObserver = ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      ? new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const node = entry.target;
          const key = node.dataset.bindKey;
          const targetValue = Number(node.dataset.bindValue);
          const startedAt = performance.now();
          const duration = 900;
          const tick = (now) => {
            const progress = Math.min(1, (now - startedAt) / duration);
            const eased = 1 - Math.pow(1 - progress, 3);
            const isRate = key.endsWith('_rate') || key.endsWith('Rate');
            const animatedValue = isRate ? targetValue * eased : Math.round(targetValue * eased);
            node.textContent = formatBinding(key, animatedValue);
            if (progress < 1) {
              window.requestAnimationFrame(tick);
            } else {
              node.textContent = formatBinding(key, targetValue);
            }
          };
          window.requestAnimationFrame(tick);
          observer.unobserve(node);
        });
      }, { threshold: 0.45 })
      : null;

    nodes.forEach((node) => {
      const key = node.getAttribute('data-bind');
      const value = resolvePath(data, key);
      node.textContent = formatBinding(key, value);
      if (bindingObserver && typeof value === 'number') {
        node.dataset.bindKey = key;
        node.dataset.bindValue = String(value);
        node.textContent = key.endsWith('_rate') || key.endsWith('Rate') ? '0.0%' : '0';
        bindingObserver.observe(node);
      }
    });
  }

  function highlightExcerpt(text) {
    const entityPattern = /(\b(?:AI|LLM|GenAI|ChatGPT|OpenAI|Copilot|agentic|artificial intelligence|machine learning|generative AI)\b|\b(?:automation|automate|automated)\b|\b\d{1,2}\+?\s*(?:years?|yrs?)\b)/gi;
    return escapeHtml(text).replace(entityPattern, (match) => {
      let entity = 'ai';
      let title = '点击查看 AI 提及编码';
      if (/^automation$|^automate$|^automated$/i.test(match)) {
        entity = 'automation';
        title = '点击查看自动化提及编码';
      } else if (/^\d/.test(match)) {
        entity = 'years';
        title = '点击查看经验年限编码';
      }
      return `<mark class="entity-tag" data-entity="${entity}" tabindex="0" role="button" title="${title}">${match}</mark>`;
    });
  }

  function renderDataNarrative(data) {
    const n = data.overall.n;
    const intro = document.getElementById('dataNarrativeIntro');
    if (intro) {
      intro.innerHTML = `2026 年 12 月 28 日，我们用浏览器自动化脚本发起 <strong>${data.meta.requests}</strong> 次公开接口请求，共拿到 <strong>${data.meta.rawRows.toLocaleString('zh-CN')}</strong> 条记录。Remotive 的多个分类请求重复返回同一组岗位，移除重复与异常记录后，<strong>${n}</strong> 条独立招聘广告进入分析。`;
    }
    const summary = document.getElementById('dataNarrativeSummary');
    if (summary) {
      summary.innerHTML = `在这些岗位中，<strong>${data.overall.ai_rate.toFixed(1)}%</strong> 提及 AI、机器学习、大模型或自动化，<strong>${data.overall.entry_rate.toFixed(1)}%</strong> 出现初级/入门信号，另有 <strong>${data.overall.years_known_rate.toFixed(1)}%</strong> 的广告写出了可识别的最低经验年限。`;
    }

    const sceneJob = data.jobs.find((job) => job.ai === 1 && job.entry === 1)
      || data.jobs.find((job) => job.ai === 1)
      || data.jobs[0];
    const scene = document.getElementById('sceneJob');
    if (scene && sceneJob) {
      scene.innerHTML = `<div class="scene-job-top"><span class="scene-source">${escapeHtml(sceneJob.source)} · ${escapeHtml(sceneJob.family)}</span><em class="sample-stamp">原始样本</em></div><h4>${escapeHtml(sceneJob.title)}</h4><p class="scene-company">${escapeHtml(sceneJob.company)} · ${escapeHtml(sceneJob.location || 'Remote')}</p><p class="decoder-hint">点击高亮词，查看它怎样被编码成数据 →</p><blockquote>${highlightExcerpt(sceneJob.excerpt)}</blockquote><a href="${escapeHtml(sceneJob.url)}" target="_blank" rel="noopener noreferrer">查看原招聘广告 ↗</a>`;
    }

    const topAi = [...data.families].sort((a, b) => b.ai_rate - a.ai_rate)[0];
    const topEntry = [...data.families].sort((a, b) => b.entry_rate - a.entry_rate)[0];
    const finding = document.getElementById('originalFinding');
    if (finding && topAi && topEntry) {
      finding.innerHTML = `<p class="eyebrow">从数据里读出一句话</p><p>岗位族对比里，<strong>${escapeHtml(topAi.family)}</strong>对 AI 的提及率最高（${topAi.ai_rate.toFixed(1)}%，n=${topAi.n}）；初级/入门信号占比最高的是<strong>${escapeHtml(topEntry.family)}</strong>（${topEntry.entry_rate.toFixed(1)}%，n=${topEntry.n}）。AI 出现在岗位描述里，并不自动等于“只招资深人士”，但它也没有自动变成新人入口。</p>`;
    }
  }

  function renderFamilyChart(data) {
    const chart = document.getElementById('familyChart');
    const buttons = Array.from(document.querySelectorAll('.family-metric-btn'));
    const note = document.getElementById('familyChartNote');
    if (!chart) return;
    const metrics = {
      ai_rate: { label: '提及 AI / 自动化', color: 'var(--red)', note: '关键词在标题、标签或岗位描述中出现即计为 1。' },
      entry_rate: { label: '出现初级/入门信号', color: 'var(--teal)', note: '包括 entry-level、junior、assistant、associate、graduate、intern、trainee 等标题或描述信号；assistant/associate也可能覆盖非应届岗位。' },
      learning_rate: { label: '提及培养 / 学习支持', color: 'var(--yellow-deep)', note: '包括 mentorship、training、learning budget、career growth 等。' },
      senior_rate: { label: '标题含资深 / 管理信号', color: 'var(--blue)', note: '仅检查职位标题中的 senior、lead、principal、manager、director 等词。' }
    };
    let activeMetric = 'ai_rate';

    function draw(metric) {
      activeMetric = metric;
      const config = metrics[metric];
      buttons.forEach((button) => {
        const active = button.dataset.metric === metric;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
      });
      const rows = [...data.families].sort((a, b) => b[metric] - a[metric] || b.n - a.n);
      const maxRate = Math.max(10, ...rows.map((row) => row[metric]));
      chart.innerHTML = rows.map((row) => {
        const width = maxRate ? (row[metric] / maxRate) * 100 : 0;
        return `<div class="family-row">
          <div class="family-name"><strong>${escapeHtml(row.family)}</strong><span>n=${row.n}</span></div>
          <div class="family-track"><i style="--target:${width.toFixed(1)}%;background:${config.color}"></i></div>
          <div class="family-value">${row[metric].toFixed(1)}%</div>
        </div>`;
      }).join('');
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          chart.querySelectorAll('.family-track i').forEach((bar, index) => {
            bar.style.transitionDelay = `${Math.min(index * 55, 330)}ms`;
            bar.classList.add('is-grown');
          });
        });
      });
      if (note) note.textContent = `${config.label}：${config.note} 条形长度按当前指标最大值归一化，右侧标注为实际百分比。`;
    }

    buttons.forEach((button) => {
      button.addEventListener('click', () => draw(button.dataset.metric || 'ai_rate'));
    });
    draw(activeMetric);
    chart.dataset.ready = 'true';
  }

  function renderExperienceChart(data) {
    const bar = document.getElementById('experienceBar');
    const legend = document.getElementById('experienceLegend');
    const insight = document.getElementById('experienceInsight');
    if (!bar || !legend) return;
    const colors = {
      unnamed: '#b9b2a5',
      'zero-one': '#2ca99f',
      'two-three': '#f1c84b',
      'four-five': '#df7d48',
      'six-plus': '#df4b2f'
    };
    const rows = data.experience.filter((row) => row.n > 0);
    bar.innerHTML = rows.map((row) => `<i style="--target:${row.rate}%;background:${colors[row.key]}" title="${escapeHtml(row.label)}：${row.n} 条，${row.rate}%"></i>`).join('');
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        bar.querySelectorAll('i').forEach((segment, index) => {
          segment.style.transitionDelay = `${Math.min(index * 90, 360)}ms`;
          segment.classList.add('is-grown');
        });
      });
    });
    legend.innerHTML = data.experience.map((row) => `<div><span class="exp-swatch" style="background:${colors[row.key]}"></span><strong>${escapeHtml(row.label)}</strong><span>${row.n} 条 · ${row.rate.toFixed(1)}%</span></div>`).join('');
    if (insight) {
      const unnamed = data.experience.find((row) => row.key === 'unnamed');
      const zeroOne = data.experience.find((row) => row.key === 'zero-one');
      insight.innerHTML = `最值得注意的不是哪一档最高，而是<strong>${unnamed.rate.toFixed(1)}%</strong>的岗位没有写出可识别的最低年限。明确落在 <strong>0—1 年</strong>的只有 ${zeroOne.n} 条（${zeroOne.rate.toFixed(1)}%）。因此，“未写年限”不能直接视为“欢迎无经验者”，它也可能是文本未标准化或门槛藏在职责描述里。`;
    }
  }

  function renderCrossTab(data) {
    const root = document.getElementById('crossTab');
    const insight = document.getElementById('crossInsight');
    if (!root) return;
    const c = data.cross;
    root.innerHTML = `
      <article class="cross-cell ai-cell">
        <p class="eyebrow">提到 AI 的岗位 · n=${c.ai_n}</p>
        <div class="cross-pair">
          <div><strong>${c.ai_entry_rate.toFixed(1)}%</strong><span>初级 / 入门信号</span><small>${c.ai_entry_n} / ${c.ai_n}</small></div>
          <div><strong>${c.ai_senior_rate.toFixed(1)}%</strong><span>资深 / 管理标题信号</span><small>${c.ai_senior_n} / ${c.ai_n}</small></div>
        </div>
      </article>
      <article class="cross-cell no-ai-cell">
        <p class="eyebrow">未提 AI 的岗位 · n=${c.non_ai_n}</p>
        <div class="cross-pair">
          <div><strong>${c.non_ai_entry_rate.toFixed(1)}%</strong><span>初级 / 入门信号</span><small>${c.non_ai_entry_n} / ${c.non_ai_n}</small></div>
          <div><strong>${c.non_ai_senior_rate.toFixed(1)}%</strong><span>资深 / 管理标题信号</span><small>${c.non_ai_senior_n} / ${c.non_ai_n}</small></div>
        </div>
      </article>`;
    if (insight) {
      const diffEntry = Math.abs(c.ai_entry_rate - c.non_ai_entry_rate);
      const diffSenior = Math.abs(c.ai_senior_rate - c.non_ai_senior_rate);
      insight.innerHTML = `提到 AI 的岗位中，初级/入门信号占比 ${c.ai_entry_rate.toFixed(1)}%，未提 AI 的岗位为 ${c.non_ai_entry_rate.toFixed(1)}%；资深/管理标题信号分别为 ${c.ai_senior_rate.toFixed(1)}% 与 ${c.non_ai_senior_rate.toFixed(1)}%。两者初级/入门信号相差 ${diffEntry.toFixed(1)} 个百分点，资深信号相差 ${diffSenior.toFixed(1)} 个百分点。<strong>相关不等于因果</strong>，这组样本只能提示：AI 更像是岗位技能要求的一部分，而非单独的“新人清退器”。`;
    }
  }

  function renderExplorer(data) {
    const cards = document.getElementById('jobCards');
    const count = document.getElementById('explorerCount');
    const familySelect = document.getElementById('explorerFamily');
    const aiFilter = document.getElementById('explorerAi');
    const entryFilter = document.getElementById('explorerEntry');
    const searchInput = document.getElementById('explorerSearch');
    const empty = document.getElementById('explorerEmpty');
    if (!cards || !familySelect) return;

    const families = [...new Set(data.jobs.map((job) => job.family))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
    families.forEach((family) => {
      const option = document.createElement('option');
      option.value = family;
      option.textContent = family;
      familySelect.appendChild(option);
    });

    function render() {
      const family = familySelect.value;
      const onlyAi = aiFilter && aiFilter.checked;
      const onlyEntry = entryFilter && entryFilter.checked;
      const query = searchInput ? searchInput.value.trim().toLowerCase() : '';
      const filtered = data.jobs
        .filter((job) => family === 'all' || job.family === family)
        .filter((job) => !onlyAi || job.ai === 1)
        .filter((job) => !onlyEntry || job.entry === 1)
        .filter((job) => !query || `${job.title} ${job.company} ${job.excerpt} ${job.tags}`.toLowerCase().includes(query))
        .sort((a, b) => (b.ai - a.ai) || (b.entry - a.entry) || String(b.date).localeCompare(String(a.date)));

      if (count) count.textContent = `显示 ${Math.min(filtered.length, 9)} / ${filtered.length} 条匹配岗位`;
      cards.innerHTML = '';
      if (empty) empty.hidden = filtered.length !== 0;

      filtered.slice(0, 9).forEach((job, index) => {
        const card = document.createElement('article');
        card.className = 'job-card';
        card.style.setProperty('--delay', `${Math.min(index * 45, 360)}ms`);
        const flags = [
          job.ai ? '<span class="job-flag ai">提及 AI</span>' : '',
          job.entry ? '<span class="job-flag entry">初级 / 入门信号</span>' : '',
          job.senior ? '<span class="job-flag senior">资深/管理</span>' : '',
          job.years !== null ? `<span class="job-flag years">${job.years} 年经验</span>` : ''
        ].filter(Boolean).join('');
        card.innerHTML = `
          <div class="job-meta"><span>${escapeHtml(job.source)}</span><span>${escapeHtml(job.family)}</span></div>
          <h4>${escapeHtml(job.title)}</h4>
          <p class="job-company">${escapeHtml(job.company)} · ${escapeHtml(job.location || 'Remote')}</p>
          <div class="job-flags">${flags}</div>
          <p class="job-excerpt">${highlightExcerpt(job.excerpt)}</p>
          <a class="job-link" href="${escapeHtml(job.url)}" target="_blank" rel="noopener noreferrer">查看原招聘广告 ↗</a>`;
        cards.appendChild(card);
      });
    }

    familySelect.addEventListener('change', render);
    aiFilter?.addEventListener('change', render);
    entryFilter?.addEventListener('change', render);
    searchInput?.addEventListener('input', render);
    render();
    cards.dataset.ready = 'true';
  }

  async function loadJson(path) {
    const response = await fetch(path, { cache: 'no-store' });
    if (!response.ok) throw new Error(`${path} returned HTTP ${response.status}`);
    return response.json();
  }

  async function boot() {
    try {
      const [remoteRaw, ...remotivePayloads] = await Promise.all([
        loadJson(REMOTE_OK_FILE),
        ...REMOTIVE_FILES.map(loadJson)
      ]);
      const data = analyze(remoteRaw, remotivePayloads);
      window.JOBS_ANALYSIS = data;
      document.documentElement.dataset.jobsData = 'ready';
      applyBindings(data);
      renderDataNarrative(data);
      renderFamilyChart(data);
      renderExperienceChart(data);
      renderCrossTab(data);
      renderExplorer(data);
      window.dispatchEvent(new CustomEvent('jobs-data-ready', { detail: data }));
    } catch (error) {
      document.documentElement.dataset.jobsData = 'error';
      const status = document.getElementById('dataLoadStatus');
      if (status) {
        status.hidden = false;
        status.innerHTML = '原创数据图表需要在本地 HTTP 模式下读取原始 JSON。请双击 <strong>“打开网页新闻.cmd”</strong> 启动页面；其余宏观内容仍可离线阅读。';
      }
      console.warn('Job data could not be loaded:', error);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
