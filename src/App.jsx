import React, { useState, useMemo, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, onSnapshot } from 'firebase/firestore';

// --- Firebase 初始化（直接連線至您的專屬 Firebase 專案） ---
const firebaseConfig = {
  apiKey: "AIzaSyBdpkxdgH5K0DyeAT_e_MBvSqTd3qf6gHU",
  authDomain: "homeroom-f1140.firebaseapp.com",
  projectId: "homeroom-f1140",
  storageBucket: "homeroom-f1140.firebasestorage.app",
  messagingSenderId: "991467323696",
  appId: "1:991467323696:web:b85e15ce4533e3127808f5"
};

const APP_ID = 'homeroom-master-db';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// 簡易登入簽章（防止透過修改瀏覽器本機儲存空間冒充其他老師帳號）
const makeAuthSig = (username, password) => {
  try {
    return btoa(unescape(encodeURIComponent(`${username}::${password}::${APP_ID}`)));
  } catch (e) {
    return `${username}_${password.length}`;
  }
};

// 預設帳號清單：admin 為您的管理員帳號；test 為獨立測試空間帳號（兩者資料完全隔離）
const DEFAULT_ACCOUNTS = [
  { username: 'admin', password: '123456', name: '彭裕翔', role: 'admin' },
  { username: 'test', password: '123456', name: '測試老師', role: 'teacher' }
];

// --- 國中 7-9 年級屆別與學期產生器 ---
const createDefaultExams = () => [
  { id: 'e1', name: '第一次段考' },
  { id: 'e2', name: '第二次段考' },
  { id: 'e3', name: '第三次段考' }
];

const createJuniorHighSemesters = (entryYear) => {
  const baseYear = Number(entryYear) || 114;
  return [
    { id: `${baseYear}-1`, year: baseYear, term: 1, name: `${baseYear}學年度 第一學期`, exams: createDefaultExams() },
    { id: `${baseYear}-2`, year: baseYear, term: 2, name: `${baseYear}學年度 第二學期`, exams: createDefaultExams() },
    { id: `${baseYear + 1}-1`, year: baseYear + 1, term: 1, name: `${baseYear + 1}學年度 第一學期`, exams: createDefaultExams() },
    { id: `${baseYear + 1}-2`, year: baseYear + 1, term: 2, name: `${baseYear + 1}學年度 第二學期`, exams: createDefaultExams() },
    { id: `${baseYear + 2}-1`, year: baseYear + 2, term: 1, name: `${baseYear + 2}學年度 第一學期`, exams: createDefaultExams() },
    { id: `${baseYear + 2}-2`, year: baseYear + 2, term: 2, name: `${baseYear + 2}學年度 第二學期`, exams: createDefaultExams() }
  ];
};

const createCohortObject = (entryYear, classOrder) => {
  const yearNum = Number(entryYear) || 114;
  const cleanOrder = String(classOrder || '01').trim();
  return {
    id: `cohort_${yearNum}_${cleanOrder}_${Date.now()}`,
    entryYear: yearNum,
    classOrder: cleanOrder,
    archived: false,
    semesters: createJuniorHighSemesters(yearNum)
  };
};

// 依據「入學學年度 + 班序 + 當前檢視學年度」自動計算當學年班級名稱（703班 -> 803班 -> 903班）
const getDynamicClassName = (cohort, semesterYear) => {
  if (!cohort) return '';
  const targetYear = semesterYear !== undefined ? Number(semesterYear) : Number(cohort.entryYear);
  const grade = 7 + (targetYear - Number(cohort.entryYear));
  const safeGrade = Math.min(9, Math.max(7, grade));
  const order = String(cohort.classOrder || '').trim();
  if (/^\d+$/.test(order)) {
    return `${safeGrade}${order.padStart(2, '0')}班`;
  }
  return `${safeGrade}年${order}班`;
};

const getCohortRangeLabel = (cohort) => {
  if (!cohort) return '';
  const first = getDynamicClassName(cohort, cohort.entryYear);
  const last = getDynamicClassName(cohort, Number(cohort.entryYear) + 2);
  return `${cohort.entryYear}入學｜${first}→${last}`;
};

const initialCohorts = [
  {
    id: 'cohort_114_03_default',
    entryYear: 114,
    classOrder: '03',
    archived: false,
    semesters: createJuniorHighSemesters(114)
  }
];

const defaultTeacherNotes =
  "※「不要擔心別人會做得比你好。你只需要每天都做得比前一天好就可以了。」\n" +
  "※請把自己有進步的成績「圈」起來以及在人數區「勾選」自己相對應分數的位置。\n" +
  "※國文手寫30分、英文手寫30分，未達「25」分者須再加強背誦。\n" +
  "※國中課程內容變難、速度變快，請靜下心分析規律，只要你願意改變方法，就在準備成為更厲害的自己！\n" +
  "提供給各位同學幾個觀念：(1)累積比拼命重要、(2)能說出口才算懂、(3)勇敢發問。\n" +
  "【考後反思區】\n" +
  "1. 此次考好/有進步的科目：________________ 做了哪些準備? ________________\n" +
  "2. 此次考差的科目：________________ 考得不理想的原因為何？ ________________\n" +
  "3. 接下來我可以做出的改變是：________________________________________________";

const inputCols = [
  { k: 'chi_choice', l: '國選' },
  { k: 'chi_written', l: '國手' },
  { k: 'eng_choice', l: '英選' },
  { k: 'eng_written', l: '英手' },
  { k: 'math', l: '數學' },
  { k: 'sci', l: '自然' },
  { k: 'soc', l: '社會' },
  { k: 'comp', l: '作文' },
  { k: 'school_rank', l: '校排' },
  { k: 'pr', l: 'PR' }
];

const printCols = [
  { k: 'num', t: '座號' },
  { k: 'name', t: '姓名' },
  { k: 'chi_choice', t: '國選' },
  { k: 'chi_written', t: '國手' },
  { k: 'chi', t: '國文\n總分' },
  { k: 'eng_choice', t: '英選' },
  { k: 'eng_written', t: '英手' },
  { k: 'eng', t: '英文\n總分' },
  { k: 'math', t: '數學' },
  { k: 'sci', t: '自然' },
  { k: 'soc', t: '社會' },
  { k: 'comp', t: '作文' },
  { k: 'avg', t: '平均' },
  { k: 'total', t: '總分' },
  { k: 'rank', t: '班排' },
  { k: 'progress', t: '班排\n進步' }
];

const v = (val) => ((typeof val === 'number' || typeof val === 'string') && val !== '' ? val : '-');

const getTodayDotDate = () => {
  const d = new Date();
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}.`;
};

// --- 成績計算邏輯 ---
const calculateDerivedScores = (rawScores = {}, students = [], includeCompInTotal = true) => {
  const calculated = [];
  students.forEach((student) => {
    const raw = rawScores[student.number] || {};
    const chi = (Number(raw.chi_choice) || 0) + (Number(raw.chi_written) || 0);
    const eng = (Number(raw.eng_choice) || 0) + (Number(raw.eng_written) || 0);
    const math = Number(raw.math) || 0;
    const sci = Number(raw.sci) || 0;
    const soc = Number(raw.soc) || 0;
    const comp = raw.comp !== undefined && raw.comp !== '' ? Number(raw.comp) : null;
    const school_rank = raw.school_rank !== undefined && raw.school_rank !== '' ? Number(raw.school_rank) : null;
    const pr = raw.pr !== undefined && raw.pr !== '' ? Number(raw.pr) : null;
    const custom1 = raw.custom1 !== undefined && raw.custom1 !== '' ? Number(raw.custom1) : null;
    const fiveSubTotal = chi + eng + math + sci + soc;
    const compVal = comp !== null ? comp : 0;
    const total = Number((fiveSubTotal + (includeCompInTotal ? compVal : 0)).toFixed(2));
    const avg = fiveSubTotal > 0 ? (fiveSubTotal / 5).toFixed(2) : 0;
    const hasData =
      (Object.keys(raw).some((k) =>
        ['chi_choice', 'chi_written', 'eng_choice', 'eng_written', 'math', 'sci', 'soc'].includes(k)
      ) &&
        fiveSubTotal > 0) ||
      (includeCompInTotal && comp !== null && total > 0);

    calculated.push({
      studentNumber: student.number,
      studentName: student.name,
      raw,
      chi,
      eng,
      math,
      sci,
      soc,
      comp,
      school_rank,
      pr,
      custom1,
      total,
      avg: Number(avg),
      hasData
    });
  });

  const validStudents = calculated.filter((s) => s.hasData).sort((a, b) => b.total - a.total);
  validStudents.forEach((s, index) => {
    s.rank = index > 0 && s.total === validStudents[index - 1].total ? validStudents[index - 1].rank : index + 1;
  });

  const resultMap = {};
  calculated.forEach((s) => {
    resultMap[s.studentNumber] = s;
  });

  return { list: calculated, map: resultMap };
};

const calculateClassStats = (processedList = [], highStdRatio = 0.5) => {
  const validList = processedList.filter((s) => s.hasData);
  const count = validList.length || 1;
  const sum = { chi_choice: 0, chi_written: 0, chi: 0, eng_choice: 0, eng_written: 0, eng: 0, math: 0, sci: 0, soc: 0, avg: 0 };
  const max = { chi_choice: 0, chi_written: 0, chi: 0, eng_choice: 0, eng_written: 0, eng: 0, math: 0, sci: 0, soc: 0 };
  const ranges = {
    '90~100': { chi: 0, eng: 0, math: 0, sci: 0, soc: 0, avg: 0 },
    '80~89': { chi: 0, eng: 0, math: 0, sci: 0, soc: 0, avg: 0 },
    '70~79': { chi: 0, eng: 0, math: 0, sci: 0, soc: 0, avg: 0 },
    '60~69': { chi: 0, eng: 0, math: 0, sci: 0, soc: 0, avg: 0 },
    '0 ~ 59': { chi: 0, eng: 0, math: 0, sci: 0, soc: 0, avg: 0 }
  };

  const addToRange = (sub, val) => {
    if (val >= 90) ranges['90~100'][sub]++;
    else if (val >= 80) ranges['80~89'][sub]++;
    else if (val >= 70) ranges['70~79'][sub]++;
    else if (val >= 60) ranges['60~69'][sub]++;
    else ranges['0 ~ 59'][sub]++;
  };

  validList.forEach((s) => {
    sum.chi_choice += Number(s.raw.chi_choice) || 0;
    sum.chi_written += Number(s.raw.chi_written) || 0;
    sum.chi += s.chi;
    sum.eng_choice += Number(s.raw.eng_choice) || 0;
    sum.eng_written += Number(s.raw.eng_written) || 0;
    sum.eng += s.eng;
    sum.math += s.math;
    sum.sci += s.sci;
    sum.soc += s.soc;
    sum.avg += s.avg;

    max.chi_choice = Math.max(max.chi_choice, Number(s.raw.chi_choice) || 0);
    max.chi_written = Math.max(max.chi_written, Number(s.raw.chi_written) || 0);
    max.chi = Math.max(max.chi, s.chi);
    max.eng_choice = Math.max(max.eng_choice, Number(s.raw.eng_choice) || 0);
    max.eng_written = Math.max(max.eng_written, Number(s.raw.eng_written) || 0);
    max.eng = Math.max(max.eng, s.eng);
    max.math = Math.max(max.math, s.math);
    max.sci = Math.max(max.sci, s.sci);
    max.soc = Math.max(max.soc, s.soc);

    addToRange('chi', s.chi);
    addToRange('eng', s.eng);
    addToRange('math', s.math);
    addToRange('sci', s.sci);
    addToRange('soc', s.soc);
    addToRange('avg', s.avg);
  });

  // 計算班級高標（依設定比例取該科前 50% 或前 25% 學生平均）
  const calcTopAvg = (getter) => {
    if (validList.length === 0) return '0.0';
    const sorted = validList.map(getter).sort((a, b) => b - a);
    const topCount = Math.max(1, Math.ceil(sorted.length * highStdRatio));
    const topSum = sorted.slice(0, topCount).reduce((acc, cur) => acc + cur, 0);
    return (topSum / topCount).toFixed(1);
  };

  return {
    totalCount: validList.length,
    max,
    highStd: {
      chi_choice: calcTopAvg((s) => Number(s.raw.chi_choice) || 0),
      chi_written: calcTopAvg((s) => Number(s.raw.chi_written) || 0),
      chi: calcTopAvg((s) => s.chi),
      eng_choice: calcTopAvg((s) => Number(s.raw.eng_choice) || 0),
      eng_written: calcTopAvg((s) => Number(s.raw.eng_written) || 0),
      eng: calcTopAvg((s) => s.eng),
      math: calcTopAvg((s) => s.math),
      sci: calcTopAvg((s) => s.sci),
      soc: calcTopAvg((s) => s.soc),
      totalAvg: calcTopAvg((s) => s.avg)
    },
    avg: {
      chi_choice: (sum.chi_choice / count).toFixed(1),
      chi_written: (sum.chi_written / count).toFixed(1),
      chi: (sum.chi / count).toFixed(1),
      eng_choice: (sum.eng_choice / count).toFixed(1),
      eng_written: (sum.eng_written / count).toFixed(1),
      eng: (sum.eng / count).toFixed(1),
      math: (sum.math / count).toFixed(1),
      sci: (sum.sci / count).toFixed(1),
      soc: (sum.soc / count).toFixed(1),
      totalAvg: (sum.avg / count).toFixed(1)
    },
    ranges: Object.entries(ranges).map(([label, data]) => ({ label, ...data }))
  };
};

const checkScoreInRange = (score, label) => {
  if (score === null || score === undefined || score === '-' || score === '') return false;
  const n = Number(score);
  if (label === '90~100' && n >= 90) return true;
  if (label === '80~89' && n >= 80 && n < 90) return true;
  if (label === '70~79' && n >= 70 && n < 80) return true;
  if (label === '60~69' && n >= 60 && n < 70) return true;
  if (label === '0 ~ 59' && n < 60) return true;
  return false;
};

// --- 元件：雷達圖 ---
const RadarChart = ({ data1, data2, classAvg }) => {
  const center = 170;
  const radius = 115;
  const subjects = ['國文', '英文', '數學', '自然', '社會'];
  const subKeyMap = { 國文: 'chi', 英文: 'eng', 數學: 'math', 自然: 'sci', 社會: 'soc' };

  const getPoint = (val, i) => {
    const angle = (Math.PI * 2 * i) / 5 - Math.PI / 2;
    const distance = ((Number(val) || 0) / 100) * radius;
    return { x: center + Math.cos(angle) * distance, y: center + Math.sin(angle) * distance };
  };

  const getPts = (src) =>
    subjects
      .map((sub, i) => getPoint(src?.[subKeyMap[sub]], i))
      .map((p) => `${p.x},${p.y}`)
      .join(' ');

  return (
    <svg
      viewBox="0 0 340 340"
      preserveAspectRatio="xMidYMid meet"
      className="w-full max-w-[260px] max-h-[260px] h-auto overflow-visible mx-auto block"
    >
      {[20, 40, 60, 80, 100].map((l) => (
        <polygon
          key={l}
          points={subjects
            .map((_, i) => getPoint(l, i))
            .map((p) => `${p.x},${p.y}`)
            .join(' ')}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth="1.5"
        />
      ))}
      {subjects.map((sub, i) => {
        const lp = getPoint(135, i);
        const ep = getPoint(100, i);
        return (
          <g key={sub}>
            <line x1={center} y1={center} x2={ep.x} y2={ep.y} stroke="#cbd5e1" strokeWidth="1.5" />
            <text
              x={lp.x}
              y={lp.y}
              textAnchor="middle"
              dominantBaseline="middle"
              className="text-[16px] font-black fill-slate-800 tracking-widest"
            >
              {sub}
            </text>
          </g>
        );
      })}
      {data2?.total > 0 && (
        <polygon
          points={getPts(data2)}
          fill="rgba(100, 116, 139, 0.16)"
          stroke="#475569"
          strokeWidth="2.5"
          strokeDasharray="5,4"
        />
      )}
      {data2?.total > 0 &&
        subjects.map((sub, i) => {
          const pt = getPoint(data2[subKeyMap[sub]], i);
          return <circle key={`prev_${sub}`} cx={pt.x} cy={pt.y} r="3.5" fill="#ffffff" stroke="#475569" strokeWidth="2" />;
        })}
      {data1?.total > 0 && (
        <polygon
          points={getPts(data1)}
          fill="rgba(249, 115, 22, 0.28)"
          stroke="#ea580c"
          strokeWidth="3"
        />
      )}
      {data1?.total > 0 &&
        subjects.map((sub, i) => {
          const pt = getPoint(data1[subKeyMap[sub]], i);
          return <circle key={sub} cx={pt.x} cy={pt.y} r="5.5" fill="#ea580c" />;
        })}
    </svg>
  );
};

// --- 元件：歷次班排／校排走勢圖（名次越前面＝數值越小，位置越靠上方） ---
const RankTrendChart = ({ title, subtitle, records, valueKey, color, badgeBg, emptyText }) => {
  const validPoints = records.filter((r) => r[valueKey] !== null && r[valueKey] !== undefined && r[valueKey] !== '');

  if (validPoints.length === 0) {
    return (
      <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl p-6 print:p-3 flex flex-col items-center justify-center min-h-[240px] print:min-h-[145px] text-center">
        <div className="text-sm print:text-xs font-black text-slate-700 mb-1">{title}</div>
        <div className="text-xs print:text-[11px] font-bold text-slate-400">{emptyText || '尚無相關排名資料'}</div>
      </div>
    );
  }

  const width = 560;
  const height = 240;
  const padLeft = 48;
  const padRight = 28;
  const padTop = 34;
  const padBottom = 52;

  const vals = validPoints.map((p) => Number(p[valueKey]));
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const yMin = Math.max(1, rawMin - Math.max(1, Math.round((rawMax - rawMin) * 0.15)));
  const yMax = rawMax + Math.max(2, Math.round((rawMax - rawMin) * 0.15));
  const ySpan = Math.max(yMax - yMin, 1);

  const getX = (idx) => {
    if (validPoints.length === 1) return (padLeft + (width - padRight)) / 2;
    return padLeft + (idx * (width - padLeft - padRight)) / (validPoints.length - 1);
  };

  // 名次越前（數值越小）越靠近頂部
  const getY = (val) => padTop + ((Number(val) - yMin) / ySpan) * (height - padTop - padBottom);

  const ticks = Array.from(new Set([yMin, Math.round((yMin + yMax) / 2), yMax])).sort((a, b) => a - b);
  const polylinePts = validPoints.map((p, i) => `${getX(i)},${getY(p[valueKey])}`).join(' ');

  return (
    <div className="bg-white border border-slate-200 print:border-slate-400 rounded-2xl print:rounded-xl p-4 print:p-2 shadow-sm print:shadow-none flex flex-col">
      <div className="flex items-center justify-between mb-2 print:mb-1">
        <div>
          <h4 className="font-black text-slate-800 text-base print:text-xs">{title}</h4>
          <p className="text-[11px] print:text-[10px] font-bold text-slate-400">
            {subtitle}（曲線越往上越進步｜例：114-1-1＝114上第1次段考）
          </p>
        </div>
        <span className={`text-xs print:text-[10px] font-black px-2.5 print:px-2 py-1 print:py-0.5 rounded-full ${badgeBg}`}>
          共 {validPoints.length} 次紀錄
        </span>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto print:max-h-[135px] overflow-visible">
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={padLeft}
              y1={getY(t)}
              x2={width - padRight}
              y2={getY(t)}
              stroke="#e2e8f0"
              strokeDasharray="4,4"
              strokeWidth="1.2"
            />
            <text
              x={padLeft - 10}
              y={getY(t)}
              textAnchor="end"
              dominantBaseline="middle"
              className="text-[11px] font-bold fill-slate-400"
            >
              第{t}名
            </text>
          </g>
        ))}

        {validPoints.length > 1 && (
          <polyline fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={polylinePts} />
        )}

        {validPoints.map((p, i) => {
          const cx = getX(i);
          const cy = getY(p[valueKey]);
          return (
            <g key={p.combId}>
              <circle cx={cx} cy={cy} r="5.5" fill="#ffffff" stroke={color} strokeWidth="3" />
              <text
                x={cx}
                y={cy - 12}
                textAnchor="middle"
                className="text-[12px] font-black"
                style={{ fill: color }}
              >
                {p[valueKey]}
              </text>
              <text
                x={cx}
                y={height - 18}
                textAnchor="end"
                transform={`rotate(-20 ${cx} ${height - 18})`}
                className="text-[10px] font-bold fill-slate-500"
              >
                {p.shortLabel}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

// --- 輔助函式：計算單一學生的歷次排名紀錄與摘要 ---
const buildStudentHistoryData = (studentNumber, cohortDerivedExams) => {
  const list = [];

  cohortDerivedExams.forEach((exObj) => {
    const sData = exObj.derivedMap[studentNumber];
    if (!sData) return;

    const hasAnyMetric = sData.hasData || sData.school_rank !== null || sData.pr !== null;
    if (!hasAnyMetric) return;

    list.push({
      combId: exObj.combId,
      semesterId: exObj.semesterId,
      examId: exObj.examId,
      semesterName: exObj.semesterName,
      className: exObj.className,
      examName: exObj.examName,
      shortLabel: exObj.shortLabel,
      total: sData.hasData ? sData.total : null,
      avg: sData.hasData ? sData.avg : null,
      rank: sData.hasData ? sData.rank : null,
      school_rank: sData.school_rank,
      pr: sData.pr,
      totalStudentsInExam: exObj.totalStudentsInExam
    });
  });

  // 計算每一次與上一次有效紀錄的進退步變化（名次數字變小＝進步，以正數表示）
  let prevValidClassRank = null;
  let prevValidSchoolRank = null;
  let prevValidPr = null;
  let prevValidTotal = null;

  const records = list.map((rec) => {
    const classRankDiff =
      rec.rank !== null && prevValidClassRank !== null ? prevValidClassRank - rec.rank : null;
    const schoolRankDiff =
      rec.school_rank !== null && prevValidSchoolRank !== null
        ? prevValidSchoolRank - rec.school_rank
        : null;
    const prDiff =
      rec.pr !== null && prevValidPr !== null ? Number((rec.pr - prevValidPr).toFixed(1)) : null;
    const totalDiff =
      rec.total !== null && prevValidTotal !== null ? rec.total - prevValidTotal : null;

    if (rec.rank !== null) prevValidClassRank = rec.rank;
    if (rec.school_rank !== null) prevValidSchoolRank = rec.school_rank;
    if (rec.pr !== null) prevValidPr = rec.pr;
    if (rec.total !== null) prevValidTotal = rec.total;

    return { ...rec, classRankDiff, schoolRankDiff, prDiff, totalDiff };
  });

  const classRanks = records.filter((r) => r.rank !== null);
  const schoolRanks = records.filter((r) => r.school_rank !== null);

  const bestClassRank = classRanks.length > 0 ? Math.min(...classRanks.map((r) => r.rank)) : null;
  const latestClassRank = classRanks.length > 0 ? classRanks[classRanks.length - 1].rank : null;
  const firstClassRank = classRanks.length > 0 ? classRanks[0].rank : null;
  const overallClassProgress = classRanks.length >= 2 ? firstClassRank - latestClassRank : null;

  const bestSchoolRank = schoolRanks.length > 0 ? Math.min(...schoolRanks.map((r) => r.school_rank)) : null;
  const latestSchoolRank = schoolRanks.length > 0 ? schoolRanks[schoolRanks.length - 1].school_rank : null;
  const firstSchoolRank = schoolRanks.length > 0 ? schoolRanks[0].school_rank : null;
  const overallSchoolProgress = schoolRanks.length >= 2 ? firstSchoolRank - latestSchoolRank : null;

  return {
    records,
    summary: {
      examCount: records.length,
      bestClassRank,
      latestClassRank,
      overallClassProgress,
      bestSchoolRank,
      latestSchoolRank,
      overallSchoolProgress
    }
  };
};

// --- 獨立元件：單一學生歷次排名追蹤單頁（支援全班連續列印，一人一頁 A4 橫式） ---
const StudentHistoryReportPage = ({
  stu,
  records,
  summary,
  currentCohort,
  teacherName,
  printDate,
  isBatchMode = false
}) => {
  return (
    <div
      className={`print-history-page space-y-6 print:space-y-0 ${
        isBatchMode ? 'mb-12 pb-8 border-b-4 border-dashed border-slate-300 last:border-b-0 last:mb-0 print:mb-0 print:pb-0 print:border-0' : ''
      }`}
    >
      {/* 列印專用標題 */}
      <div className="hidden print:flex items-end justify-between border-b-[3px] border-slate-900 pb-1.5 shrink-0">
        <h1 className="text-xl font-black text-slate-900 tracking-widest">
          {getCohortRangeLabel(currentCohort)} 歷次班排與校排進步追蹤表 — {stu.number}號 {stu.name}
        </h1>
        <span className="text-xs font-black text-slate-600">
          導師 {teacherName} {printDate}
        </span>
      </div>

      {/* 關鍵統計卡片 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 print:grid-cols-4 gap-4 print:gap-2 shrink-0">
        <div className="bg-white p-4 print:p-2 rounded-2xl print:rounded-xl border border-slate-200 print:border-slate-400 shadow-sm print:shadow-none">
          <div className="text-xs print:text-[10px] font-black text-slate-400">追蹤學生</div>
          <div className="text-2xl print:text-base font-black text-slate-900 mt-1 print:mt-0.5">
            {stu.number}號 {stu.name}
          </div>
          <div className="text-xs print:text-[10px] font-bold text-slate-500 mt-1 print:mt-0.5">
            累計建檔 {summary.examCount} 次段考
          </div>
        </div>

        <div className="bg-white p-4 print:p-2 rounded-2xl print:rounded-xl border border-orange-200 print:border-slate-400 shadow-sm print:shadow-none">
          <div className="text-xs print:text-[10px] font-black text-orange-600">班排表現（最佳 / 最新）</div>
          <div className="text-2xl print:text-base font-black text-slate-900 mt-1 print:mt-0.5">
            {summary.bestClassRank !== null ? `第 ${summary.bestClassRank} 名` : '-'}{' '}
            <span className="text-sm print:text-xs font-bold text-slate-400">
              / {summary.latestClassRank !== null ? `第 ${summary.latestClassRank} 名` : '-'}
            </span>
          </div>
          <div className="text-xs print:text-[10px] font-black mt-1 print:mt-0.5">
            {summary.overallClassProgress !== null ? (
              <span
                className={
                  summary.overallClassProgress > 0
                    ? 'text-emerald-600'
                    : summary.overallClassProgress < 0
                    ? 'text-rose-600'
                    : 'text-slate-500'
                }
              >
                與首次相比：
                {summary.overallClassProgress > 0
                  ? `進步 ${summary.overallClassProgress} 名`
                  : summary.overallClassProgress < 0
                  ? `退步 ${Math.abs(summary.overallClassProgress)} 名`
                  : '持平'}
              </span>
            ) : (
              <span className="text-slate-400">需 2 次以上紀錄可比較</span>
            )}
          </div>
        </div>

        <div className="bg-white p-4 print:p-2 rounded-2xl print:rounded-xl border border-blue-200 print:border-slate-400 shadow-sm print:shadow-none">
          <div className="text-xs print:text-[10px] font-black text-blue-600">校排表現（最佳 / 最新）</div>
          <div className="text-2xl print:text-base font-black text-slate-900 mt-1 print:mt-0.5">
            {summary.bestSchoolRank !== null ? `第 ${summary.bestSchoolRank} 名` : '-'}{' '}
            <span className="text-sm print:text-xs font-bold text-slate-400">
              / {summary.latestSchoolRank !== null ? `第 ${summary.latestSchoolRank} 名` : '-'}
            </span>
          </div>
          <div className="text-xs print:text-[10px] font-black mt-1 print:mt-0.5">
            {summary.overallSchoolProgress !== null ? (
              <span
                className={
                  summary.overallSchoolProgress > 0
                    ? 'text-emerald-600'
                    : summary.overallSchoolProgress < 0
                    ? 'text-rose-600'
                    : 'text-slate-500'
                }
              >
                與首次相比：
                {summary.overallSchoolProgress > 0
                  ? `進步 ${summary.overallSchoolProgress} 名`
                  : summary.overallSchoolProgress < 0
                  ? `退步 ${Math.abs(summary.overallSchoolProgress)} 名`
                  : '持平'}
              </span>
            ) : (
              <span className="text-slate-400">需 2 次以上校排可比較</span>
            )}
          </div>
        </div>

        <div className="bg-white p-4 print:p-2 rounded-2xl print:rounded-xl border border-emerald-200 print:border-slate-400 shadow-sm print:shadow-none">
          <div className="text-xs print:text-[10px] font-black text-emerald-700">最近一次進退步</div>
          {records.length > 0 ? (
            (() => {
              const latest = records[records.length - 1];
              return (
                <div className="mt-1 print:mt-0.5 space-y-0.5">
                  <div className="text-xs print:text-[10px] font-bold text-slate-500 truncate">
                    {latest.className} {latest.examName}
                  </div>
                  <div className="text-sm print:text-[11px] font-black leading-tight">
                    班排：
                    {latest.classRankDiff === null ? (
                      <span className="text-slate-400">-</span>
                    ) : latest.classRankDiff > 0 ? (
                      <span className="text-emerald-600">▲ 進步 {latest.classRankDiff} 名</span>
                    ) : latest.classRankDiff < 0 ? (
                      <span className="text-rose-600">▼ 退步 {Math.abs(latest.classRankDiff)} 名</span>
                    ) : (
                      <span className="text-slate-500">持平</span>
                    )}
                  </div>
                  <div className="text-sm print:text-[11px] font-black leading-tight">
                    校排：
                    {latest.schoolRankDiff === null ? (
                      <span className="text-slate-400">-</span>
                    ) : latest.schoolRankDiff > 0 ? (
                      <span className="text-emerald-600">▲ 進步 {latest.schoolRankDiff} 名</span>
                    ) : latest.schoolRankDiff < 0 ? (
                      <span className="text-rose-600">▼ 退步 {Math.abs(latest.schoolRankDiff)} 名</span>
                    ) : (
                      <span className="text-slate-500">持平</span>
                    )}
                  </div>
                </div>
              );
            })()
          ) : (
            <div className="text-sm print:text-xs font-bold text-slate-400 mt-2 print:mt-1">尚無考試紀錄</div>
          )}
        </div>
      </div>

      {/* 雙走勢圖：左班排、右校排 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 print:grid-cols-2 gap-6 print:gap-3 shrink-0">
        <RankTrendChart
          title="歷次班排走勢圖"
          subtitle="顯示國中三年各次段考班級排名變化"
          records={records}
          valueKey="rank"
          color="#ea580c"
          badgeBg="bg-orange-50 text-orange-700 border border-orange-200"
          emptyText="尚無班排成績資料"
        />
        <RankTrendChart
          title="歷次校排走勢圖"
          subtitle="顯示國中三年各次段考全校排名變化"
          records={records}
          valueKey="school_rank"
          color="#2563eb"
          badgeBg="bg-blue-50 text-blue-700 border border-blue-200"
          emptyText="尚未於「輸入成績」填入校排資料"
        />
      </div>

      {/* 歷次班排／校排進步明細表 */}
      <div className="bg-white rounded-2xl print:rounded-xl shadow-sm print:shadow-none border border-slate-200 print:border-slate-400 overflow-hidden print:flex-1 print:min-h-0 flex flex-col">
        <div className="p-4 print:px-3 print:py-1.5 bg-slate-50 border-b border-slate-200 print:border-slate-300 flex justify-between items-center shrink-0">
          <span className="font-black text-slate-800 text-base print:text-xs">
            歷次班排與校排進步明細表（依考試時間順序）
          </span>
          <span className="text-xs print:text-[10px] font-bold text-slate-500">
            ▲ 綠色代表名次進步，▼ 紅色代表名次退步
          </span>
        </div>
        <div className="overflow-x-auto print:overflow-visible">
          <table
            className={`w-full text-center text-sm border-collapse ${
              records.length > 12 ? 'print:text-[10px]' : 'print:text-[11px]'
            }`}
          >
            <thead className="bg-white text-slate-500 font-black border-b-2 border-slate-200 print:border-slate-400">
              <tr>
                <th className="p-3 print:py-1 print:px-2 text-left">學期 / 班級 / 段考</th>
                <th className="p-3 print:py-1 print:px-1.5">總分</th>
                <th className="p-3 print:py-1 print:px-1.5">平均</th>
                <th className="p-3 print:py-1 print:px-1.5 text-orange-700 bg-orange-50/40">班排</th>
                <th className="p-3 print:py-1 print:px-1.5 bg-orange-50/40">班排進步</th>
                <th className="p-3 print:py-1 print:px-1.5 text-blue-700 bg-blue-50/40">校排</th>
                <th className="p-3 print:py-1 print:px-1.5 bg-blue-50/40">校排進步</th>
                <th className="p-3 print:py-1 print:px-1.5">PR 值</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 print:divide-slate-300 font-bold text-slate-700">
              {records.map((r) => (
                <tr key={r.combId} className="hover:bg-slate-50 transition-colors">
                  <td className="p-3 print:py-0.5 print:px-2 text-left font-black text-slate-800 whitespace-nowrap">
                    <span>{r.semesterName}</span>
                    <span className="mx-1.5 text-xs print:text-[10px] bg-slate-100 border border-slate-200 px-2 print:px-1.5 py-0.5 print:py-0 rounded-full text-slate-600">
                      {r.className}
                    </span>
                    <span className="text-blue-700">{r.examName}</span>
                  </td>
                  <td className="p-3 print:py-0.5 print:px-1.5 whitespace-nowrap">
                    <span>{r.total !== null ? r.total : '-'}</span>
                    {r.totalDiff !== null && (
                      <span
                        className={`ml-1.5 text-[11px] print:text-[10px] font-black ${
                          r.totalDiff > 0
                            ? 'text-emerald-600'
                            : r.totalDiff < 0
                            ? 'text-rose-500'
                            : 'text-slate-400'
                        }`}
                      >
                        ({r.totalDiff > 0 ? `+${r.totalDiff}` : r.totalDiff})
                      </span>
                    )}
                  </td>
                  <td
                    className={`p-3 print:py-0.5 print:px-1.5 ${
                      r.avg !== null && r.avg < 60 ? 'text-rose-600 font-black' : ''
                    }`}
                  >
                    {r.avg !== null ? r.avg : '-'}
                  </td>
                  <td className="p-3 print:py-0.5 print:px-1.5 font-black text-orange-700 bg-orange-50/20 text-base print:text-xs">
                    {r.rank !== null ? r.rank : '-'}
                  </td>
                  <td className="p-3 print:py-0.5 print:px-1.5 bg-orange-50/20">
                    {r.classRankDiff === null ? (
                      <span className="text-slate-300">-</span>
                    ) : r.classRankDiff > 0 ? (
                      <span className="inline-flex items-center px-2 print:px-1.5 py-0.5 print:py-0 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-black text-xs print:text-[10px]">
                        ▲ +{r.classRankDiff}
                      </span>
                    ) : r.classRankDiff < 0 ? (
                      <span className="inline-flex items-center px-2 print:px-1.5 py-0.5 print:py-0 rounded-md bg-rose-50 text-rose-700 border border-rose-200 font-black text-xs print:text-[10px]">
                        ▼ {r.classRankDiff}
                      </span>
                    ) : (
                      <span className="text-slate-400 text-xs print:text-[10px]">持平</span>
                    )}
                  </td>
                  <td className="p-3 print:py-0.5 print:px-1.5 font-black text-blue-700 bg-blue-50/20 text-base print:text-xs">
                    {r.school_rank !== null ? r.school_rank : '-'}
                  </td>
                  <td className="p-3 print:py-0.5 print:px-1.5 bg-blue-50/20">
                    {r.schoolRankDiff === null ? (
                      <span className="text-slate-300">-</span>
                    ) : r.schoolRankDiff > 0 ? (
                      <span className="inline-flex items-center px-2 print:px-1.5 py-0.5 print:py-0 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-black text-xs print:text-[10px]">
                        ▲ +{r.schoolRankDiff}
                      </span>
                    ) : r.schoolRankDiff < 0 ? (
                      <span className="inline-flex items-center px-2 print:px-1.5 py-0.5 print:py-0 rounded-md bg-rose-50 text-rose-700 border border-rose-200 font-black text-xs print:text-[10px]">
                        ▼ {r.schoolRankDiff}
                      </span>
                    ) : (
                      <span className="text-slate-400 text-xs print:text-[10px]">持平</span>
                    )}
                  </td>
                  <td className="p-3 print:py-0.5 print:px-1.5 whitespace-nowrap">
                    <span>{r.pr !== null ? r.pr : '-'}</span>
                    {r.prDiff !== null && (
                      <span
                        className={`ml-1.5 text-[11px] print:text-[10px] font-black ${
                          r.prDiff > 0
                            ? 'text-blue-600'
                            : r.prDiff < 0
                            ? 'text-amber-600'
                            : 'text-slate-400'
                        }`}
                      >
                        ({r.prDiff > 0 ? `+${r.prDiff}` : r.prDiff})
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {records.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-8 text-slate-400 font-bold">
                    這位學生目前尚未有任何已建檔的段考成績紀錄。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 歷次追蹤表底部簽名欄 */}
      <div className="flex justify-end items-end gap-8 pt-2 px-1 shrink-0">
        <span className="font-black text-sm print:text-xs text-slate-800">
          導師 {teacherName} {printDate}
        </span>
        <span className="font-black text-sm print:text-xs text-slate-800">
          家長簽名：_______________________
        </span>
      </div>
    </div>
  );
};

// --- 登入畫面元件（單純帳號密碼制，免設定 Firebase Auth） ---
const AuthScreen = ({ accounts, accountsLoaded, onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanUser = username.trim();
    const cleanPass = password.trim();
    if (!cleanUser || !cleanPass) {
      setAuthError('請輸入帳號與密碼。');
      return;
    }

    const list = accounts && accounts.length > 0 ? accounts : DEFAULT_ACCOUNTS;
    const matched = list.find((acc) => acc.username === cleanUser && acc.password === cleanPass);
    if (!matched) {
      setAuthError('帳號或密碼錯誤，請重新確認。');
      return;
    }

    setAuthError('');
    onLoginSuccess(matched);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-blue-50/40 to-slate-100 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-3xl shadow-xl border border-slate-200 p-8">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-slate-900 text-emerald-400 text-2xl font-black mb-3 shadow-md">
            📊
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-wide">國中導師成績單管理系統</h1>
          <p className="text-xs font-bold text-slate-500 mt-1.5">
            支援 7–9 年級自動升級・獨立帳號資料庫・畢業班級封存
          </p>
        </div>

        {authError && (
          <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl leading-relaxed">
            ⚠️ {authError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-black text-slate-600 mb-1">教師帳號</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="請輸入教師帳號（測試版：test）"
              className="w-full border-2 border-slate-200 rounded-xl px-4 py-3 text-sm font-bold text-slate-800 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none transition"
              autoFocus
              required
            />
          </div>
          <div>
            <label className="block text-xs font-black text-slate-600 mb-1">密碼</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="請輸入密碼（測試版：123456）"
              className="w-full border-2 border-slate-200 rounded-xl px-4 py-3 text-sm font-bold text-slate-800 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none transition"
              required
            />
          </div>
          <button
            type="submit"
            disabled={!accountsLoaded}
            className="w-full bg-slate-900 hover:bg-blue-700 text-white font-black py-3.5 rounded-xl shadow-md transition text-sm disabled:opacity-60"
          >
            {accountsLoaded ? '登入系統' : '載入帳號設定中...'}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-slate-100 text-center text-[11px] font-bold text-slate-400">
          測試體驗帳號：<span className="text-slate-600">test</span> ／ 密碼：<span className="text-slate-600">123456</span>
        </div>
      </div>
    </div>
  );
};

// --- 元件：單張 A4 橫式個人成績單 ---
const ReportCardView = ({
  stu,
  currentData,
  previousData,
  stats,
  currentSemesterObj,
  displayClassName,
  cExam,
  teacherNotes = defaultTeacherNotes,
  teacherName = '導師',
  printDate = getTodayDotDate(),
  noteFontSize = 13,
  noteLineHeight = 1.4
}) => {
  if (!stu) {
    return (
      <div className="w-full max-w-[1050px] bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400 font-bold">
        目前尚無學生名單，請先至「名單管理」匯入學生後再預覽列印。
      </div>
    );
  }

  const sData = currentData?.map?.[stu.number] || {};
  const pData = previousData?.map?.[stu.number] || null;
  const hasPrev = Boolean(previousData && pData?.hasData);

  const nameLen = (stu.name || '').length;
  const nameSizeClass =
    nameLen >= 5 ? 'text-[12px]' : nameLen === 4 ? 'text-[14px]' : 'text-[17px]';

  const renderWrittenCell = (val) => {
    if (val === '' || val === null || val === undefined) return '-';
    const n = Number(val);
    const isHigh = n >= 25;
    const isFull = n === 30;
    return (
      <span className={isHigh ? 'font-black text-amber-950' : ''}>
        {n}
        {isFull && <span className="ml-0.5 text-emerald-700 font-black text-[12px]">✓</span>}
      </span>
    );
  };

  const renderScoreCell = (val, checkFail = true) => {
    if (!sData.hasData || val === '' || val === null || val === undefined) return '-';
    const n = Number(val);
    const isFail = checkFail && n < 60;
    return (
      <span className={isFail ? 'text-rose-700 font-black' : ''}>
        {n}
        {isFail && <span className="ml-0.5 text-[11px]">△</span>}
      </span>
    );
  };

  const writtenCellBg = (val) => {
    if (val !== '' && val !== null && val !== undefined && Number(val) >= 25) {
      return 'bg-amber-100/90';
    }
    return '';
  };

  const failCellBg = (val) => {
    if (sData.hasData && val !== '' && val !== null && val !== undefined && Number(val) < 60) {
      return 'bg-rose-50/90';
    }
    return '';
  };

  const distCols = [
    { k: 'chi_choice', hasDist: false },
    { k: 'chi_written', hasDist: false },
    { k: 'chi', hasDist: true },
    { k: 'eng_choice', hasDist: false },
    { k: 'eng_written', hasDist: false },
    { k: 'eng', hasDist: true },
    { k: 'math', hasDist: true },
    { k: 'sci', hasDist: true },
    { k: 'soc', hasDist: true },
    { k: 'comp', hasDist: false },
    { k: 'avg', hasDist: true }
  ];

  return (
    <div className="w-[297mm] max-w-full bg-white shadow-lg border border-slate-300 p-6 mb-8 print-page text-black flex flex-col">
      {/* 標題與圖例 */}
      <div className="relative flex items-center justify-center mb-2 shrink-0">
        <h2 className="text-[22px] font-black tracking-[0.12em] text-black text-center">
          {currentSemesterObj?.name} {displayClassName} {cExam?.name}
        </h2>
        <div className="absolute right-0 bottom-0 flex items-center gap-2.5 text-[11px] font-black text-slate-700">
          <span className="bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded">手寫≥25醒目</span>
          <span className="text-emerald-700">✓ 手寫滿分30</span>
          <span className="text-rose-700">△ 不及格(&lt;60)</span>
        </div>
      </div>

      {/* 主成績表格 */}
      <table className="w-full border-[3px] border-black border-collapse text-center table-fixed shrink-0">
        <colgroup>
          <col style={{ width: '4.2%' }} />
          <col style={{ width: '9.0%' }} />
          <col style={{ width: '5.2%' }} />
          <col style={{ width: '5.2%' }} />
          <col style={{ width: '6.2%' }} />
          <col style={{ width: '5.2%' }} />
          <col style={{ width: '5.2%' }} />
          <col style={{ width: '6.2%' }} />
          <col style={{ width: '6.0%' }} />
          <col style={{ width: '6.0%' }} />
          <col style={{ width: '6.0%' }} />
          <col style={{ width: '5.2%' }} />
          <col style={{ width: '7.2%' }} />
          <col style={{ width: '8.2%' }} />
          <col style={{ width: '7.0%' }} />
          <col style={{ width: '8.0%' }} />
        </colgroup>
        <thead>
          <tr className="bg-slate-100 font-black text-[13px] leading-tight">
            {printCols.map((col) => (
              <th
                key={col.k}
                className="border-[1.5px] border-black py-1.5 px-0.5 whitespace-pre-line align-middle"
              >
                {col.t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="font-bold text-[15px]">
          {/* 本次個人成績 */}
          <tr className="h-[34px]">
            <td className="border-[1.5px] border-black font-black">{stu.number}</td>
            <td className={`border-[1.5px] border-black font-black whitespace-nowrap px-0.5 ${nameSizeClass}`}>
              {stu.name}
            </td>
            <td className="border-[1.5px] border-black">{v(sData.raw?.chi_choice)}</td>
            <td className={`border-[1.5px] border-black ${writtenCellBg(sData.raw?.chi_written)}`}>
              {renderWrittenCell(sData.raw?.chi_written)}
            </td>
            <td className={`border-[1.5px] border-black font-black ${failCellBg(sData.chi)}`}>
              {renderScoreCell(sData.chi)}
            </td>
            <td className="border-[1.5px] border-black">{v(sData.raw?.eng_choice)}</td>
            <td className={`border-[1.5px] border-black ${writtenCellBg(sData.raw?.eng_written)}`}>
              {renderWrittenCell(sData.raw?.eng_written)}
            </td>
            <td className={`border-[1.5px] border-black font-black ${failCellBg(sData.eng)}`}>
              {renderScoreCell(sData.eng)}
            </td>
            <td className={`border-[1.5px] border-black ${failCellBg(sData.math)}`}>
              {renderScoreCell(sData.math)}
            </td>
            <td className={`border-[1.5px] border-black ${failCellBg(sData.sci)}`}>
              {renderScoreCell(sData.sci)}
            </td>
            <td className={`border-[1.5px] border-black ${failCellBg(sData.soc)}`}>
              {renderScoreCell(sData.soc)}
            </td>
            <td className="border-[1.5px] border-black">{v(sData.comp)}</td>
            <td className={`border-[1.5px] border-black font-black ${failCellBg(sData.avg)}`}>
              {renderScoreCell(sData.avg)}
            </td>
            <td className="border-[1.5px] border-black font-black text-[16px]">
              {sData.hasData ? sData.total : '-'}
            </td>
            <td className="border-[1.5px] border-black font-black text-[16px]">
              {sData.hasData ? sData.rank : '-'}
            </td>
            <td className="border-[1.5px] border-black font-black text-[14px]">
              {sData.hasData && hasPrev ? (
                sData.progress > 0 ? (
                  <span className="text-emerald-700">▲ +{sData.progress}</span>
                ) : sData.progress < 0 ? (
                  <span className="text-rose-700">▼ {sData.progress}</span>
                ) : (
                  '-'
                )
              ) : (
                ''
              )}
            </td>
          </tr>

          {/* 該科排名 */}
          <tr className="h-[26px] text-[13px] bg-slate-50/60">
            <td colSpan={2} className="border-[1.5px] border-black font-black">
              該科排名
            </td>
            <td className="border-[1.5px] border-black">-</td>
            <td className="border-[1.5px] border-black">-</td>
            <td className="border-[1.5px] border-black">{sData.hasData ? sData.rankings?.chi : '-'}</td>
            <td className="border-[1.5px] border-black">-</td>
            <td className="border-[1.5px] border-black">-</td>
            <td className="border-[1.5px] border-black">{sData.hasData ? sData.rankings?.eng : '-'}</td>
            <td className="border-[1.5px] border-black">{sData.hasData ? sData.rankings?.math : '-'}</td>
            <td className="border-[1.5px] border-black">{sData.hasData ? sData.rankings?.sci : '-'}</td>
            <td className="border-[1.5px] border-black">{sData.hasData ? sData.rankings?.soc : '-'}</td>
            <td className="border-[1.5px] border-black">{sData.hasData ? sData.rankings?.comp : '-'}</td>
            <td className="border-[1.5px] border-black"></td>
            <td className="border-[1.5px] border-black"></td>
            <td className="border-[1.5px] border-black"></td>
            <td className="border-[1.5px] border-black"></td>
          </tr>

          {/* 上次對照 */}
          <tr className="h-[26px] text-[13px] border-b-[3px] border-black">
            <td colSpan={2} className="border-[1.5px] border-black font-black">
              上次對照
            </td>
            <td className="border-[1.5px] border-black">{hasPrev ? v(pData.raw?.chi_choice) : ''}</td>
            <td className="border-[1.5px] border-black">{hasPrev ? v(pData.raw?.chi_written) : ''}</td>
            <td className="border-[1.5px] border-black">{hasPrev ? pData.chi : ''}</td>
            <td className="border-[1.5px] border-black">{hasPrev ? v(pData.raw?.eng_choice) : ''}</td>
            <td className="border-[1.5px] border-black">{hasPrev ? v(pData.raw?.eng_written) : ''}</td>
            <td className="border-[1.5px] border-black">{hasPrev ? pData.eng : ''}</td>
            <td className="border-[1.5px] border-black">{hasPrev ? pData.math : ''}</td>
            <td className="border-[1.5px] border-black">{hasPrev ? pData.sci : ''}</td>
            <td className="border-[1.5px] border-black">{hasPrev ? pData.soc : ''}</td>
            <td className="border-[1.5px] border-black">{hasPrev ? v(pData.comp) : ''}</td>
            <td className="border-[1.5px] border-black">{hasPrev ? pData.avg : ''}</td>
            <td className="border-[1.5px] border-black">{hasPrev ? pData.total : ''}</td>
            <td className="border-[1.5px] border-black">{hasPrev ? pData.rank : ''}</td>
            <td className="border-[1.5px] border-black"></td>
          </tr>

          {/* 組距人數分佈 + 右側個人成績雷達圖 */}
          {(stats?.ranges || []).map((rangeRow, rIdx) => (
            <tr key={rangeRow.label} className="h-[24px] text-[13px]">
              {rIdx === 0 && (
                <td rowSpan={5} className="border-[1.5px] border-black font-black leading-snug text-[15px]">
                  人
                  <br />
                  數
                </td>
              )}
              <td className="border-[1.5px] border-black font-black text-[12px]">{rangeRow.label}</td>
              {distCols.map((dc) => {
                if (!dc.hasDist) {
                  return <td key={dc.k} className="border-[1.5px] border-black"></td>;
                }
                const isStudentHere = sData.hasData && checkScoreInRange(sData[dc.k], rangeRow.label);
                return (
                  <td key={dc.k} className="border-[1.5px] border-black relative">
                    <span>{rangeRow[dc.k]}</span>
                    {isStudentHere && (
                      <span className="inline-block w-2 h-2 rounded-full bg-slate-800 ml-1 align-middle" />
                    )}
                  </td>
                );
              })}
              {rIdx === 0 && (
                <td
                  colSpan={3}
                  rowSpan={9}
                  className="border-[1.5px] border-black align-middle p-1.5 bg-white"
                >
                  <div className="flex flex-col items-center justify-center h-full">
                    <div className="text-[13px] font-black text-slate-900 leading-none">個人成績雷達圖</div>
                    <div className="flex items-center gap-2 text-[10px] font-bold text-slate-500 mt-1 mb-0.5">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-0.5 bg-orange-600 inline-block"></span>本次
                      </span>
                      {hasPrev && (
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-0.5 border-t-2 border-dashed border-slate-600 inline-block"></span>
                          上次
                        </span>
                      )}
                    </div>
                    <div className="w-full max-w-[195px]">
                      <RadarChart data1={sData} data2={pData} />
                    </div>
                  </div>
                </td>
              )}
            </tr>
          ))}

          {/* 總計 */}
          <tr className="h-[24px] text-[13px]">
            <td colSpan={2} className="border-[1.5px] border-black font-black">
              總計
            </td>
            {distCols.map((dc) => (
              <td key={dc.k} className="border-[1.5px] border-black">
                {dc.hasDist ? stats?.totalCount ?? 0 : ''}
              </td>
            ))}
          </tr>

          {/* 最高分 */}
          <tr className="h-[24px] text-[13px]">
            <td colSpan={2} className="border-[1.5px] border-black font-black">
              最高分
            </td>
            <td className="border-[1.5px] border-black">{stats?.max?.chi_choice ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.max?.chi_written ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.max?.chi ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.max?.eng_choice ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.max?.eng_written ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.max?.eng ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.max?.math ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.max?.sci ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.max?.soc ?? '-'}</td>
            <td className="border-[1.5px] border-black"></td>
            <td className="border-[1.5px] border-black">-</td>
          </tr>

          {/* 高標 */}
          <tr className="h-[24px] text-[13px] bg-blue-50/30">
            <td colSpan={2} className="border-[1.5px] border-black font-black">
              高標
            </td>
            <td className="border-[1.5px] border-black">{stats?.highStd?.chi_choice ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.highStd?.chi_written ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.highStd?.chi ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.highStd?.eng_choice ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.highStd?.eng_written ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.highStd?.eng ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.highStd?.math ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.highStd?.sci ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.highStd?.soc ?? '-'}</td>
            <td className="border-[1.5px] border-black"></td>
            <td className="border-[1.5px] border-black">{stats?.highStd?.totalAvg ?? '-'}</td>
          </tr>

          {/* 平均 */}
          <tr className="h-[24px] text-[13px]">
            <td colSpan={2} className="border-[1.5px] border-black font-black">
              平均
            </td>
            <td className="border-[1.5px] border-black">{stats?.avg?.chi_choice ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.avg?.chi_written ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.avg?.chi ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.avg?.eng_choice ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.avg?.eng_written ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.avg?.eng ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.avg?.math ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.avg?.sci ?? '-'}</td>
            <td className="border-[1.5px] border-black">{stats?.avg?.soc ?? '-'}</td>
            <td className="border-[1.5px] border-black"></td>
            <td className="border-[1.5px] border-black">{stats?.avg?.totalAvg ?? '-'}</td>
          </tr>
        </tbody>
      </table>

      {/* 老師回饋文字區（緊湊行距、滿版寬度，列印與預覽完全一致） */}
      <div className="flex-1 min-h-0 mt-0 mx-0 px-3.5 pt-2 pb-2 border-x-[3px] border-b-[3px] border-black flex flex-col justify-between bg-white relative min-h-[190px] print:min-h-0">
        <div
          className="flex-1 min-h-0 overflow-hidden font-bold text-slate-900 whitespace-pre-wrap w-full break-words"
          style={{ fontSize: `${noteFontSize}px`, lineHeight: noteLineHeight }}
        >
          {teacherNotes}
        </div>
        <div className="flex justify-end items-end gap-8 pt-2 pb-2.5 shrink-0 border-t border-dashed border-slate-300 mt-1">
          <span className="font-black text-[15px] text-slate-900">
            導師 {teacherName} {printDate}
          </span>
          <span className="font-black text-[15px] text-slate-900">
            家長簽名：_______________________
          </span>
        </div>
      </div>
    </div>
  );
};

// --- 主程式 App ---
export default function App() {
  const [accounts, setAccounts] = useState(DEFAULT_ACCOUNTS);
  const [accountsLoaded, setAccountsLoaded] = useState(false);
  const [loggedInUser, setLoggedInUser] = useState(() => {
    try {
      const saved = localStorage.getItem('rc_current_account');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });

  const [activeTab, setActiveTab] = useState('scoreDashboard');
  const [saveStatus, setSaveStatus] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [errorStatus, setErrorStatus] = useState('');

  // 自訂彈出視窗（confirm / prompt / addCohort / addAccount）
  const [dialog, setDialog] = useState({ isOpen: false, type: 'confirm', message: '', onConfirm: null });
  const [dialogInput, setDialogInput] = useState('');
  const [newCohortModal, setNewCohortModal] = useState({ isOpen: false, entryYear: '114', classOrder: '03' });
  const [newAccountForm, setNewAccountForm] = useState({ username: '', password: '', name: '' });
  const [ownPasswordForm, setOwnPasswordForm] = useState({ current: '', next: '' });
  const [accountMsg, setAccountMsg] = useState('');

  const showConfirm = (message, onConfirm) => {
    setDialog({ isOpen: true, type: 'confirm', message, onConfirm });
  };
  const showPrompt = (message, defaultVal, onConfirm) => {
    setDialogInput(defaultVal || '');
    setDialog({ isOpen: true, type: 'prompt', message, onConfirm });
  };
  // 使用者專屬設定（屆別班級列表 + 導師署名 + 列印日期 + 備註字體與行距 + 常用備註範本 + 總分是否含作文）
  const [cohorts, setCohorts] = useState(initialCohorts);
  const [teacherName, setTeacherName] = useState('導師');
  const [printDate, setPrintDate] = useState(getTodayDotDate);
  const [noteFontSize, setNoteFontSize] = useState(13);
  const [noteLineHeight, setNoteLineHeight] = useState(1.4);
  const [savedNoteTemplates, setSavedNoteTemplates] = useState([]);
  const [includeCompInTotal, setIncludeCompInTotal] = useState(true);
  const [highStdRatio, setHighStdRatio] = useState(() => {
    try {
      const saved = Number(localStorage.getItem('rc_high_std_ratio'));
      return saved === 0.25 ? 0.25 : 0.5;
    } catch (e) {
      return 0.5;
    }
  });
  const [showArchived, setShowArchived] = useState(false);

  // 當前選定狀態
  const [currentCohortId, setCurrentCohortId] = useState(initialCohorts[0].id);
  const [currentSemesterId, setCurrentSemesterId] = useState(initialCohorts[0].semesters[1].id);
  const [currentExamId, setCurrentExamId] = useState('e1');
  const [compareExamId, setCompareExamId] = useState('AUTO');
  const [selectedStudent, setSelectedStudent] = useState('ALL');
  const [historyStudentNum, setHistoryStudentNum] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'number', direction: 'asc' });

  // 管理員限定：同年級暫定校排狀態（一般老師與 test 帳號完全不可見）
  const [provisionalRankData, setProvisionalRankData] = useState(null);
  const [isCalcProvisional, setIsCalcProvisional] = useState(false);
  const [showProvisionalModal, setShowProvisionalModal] = useState(false);
  const [provisionalModalTab, setProvisionalModalTab] = useState('students');
  const [adminPreviewReportCard, setAdminPreviewReportCard] = useState(null);
  const [previewAsTeacher, setPreviewAsTeacher] = useState(false);
  const [showSubjectSubtotals, setShowSubjectSubtotals] = useState(true);

  // 各屆別班級專屬資料狀態（key 為 cohort.id）
  const [studentsDB, setStudentsDB] = useState({});
  const [scoresDB, setScoresDB] = useState({});
  const [teacherNotes, setTeacherNotes] = useState(defaultTeacherNotes);
  const [batchImportText, setBatchImportText] = useState('');
  const [singleStudentForm, setSingleStudentForm] = useState({ number: '', name: '', gender: 'M' });
  const [studentFormError, setStudentFormError] = useState('');
  const [editStudentModal, setEditStudentModal] = useState({
    isOpen: false,
    originalNumber: null,
    number: '',
    name: '',
    gender: 'M',
    moveScores: true,
    error: ''
  });

  const debounceTimers = useRef({});
  const settingsTimer = useRef(null);

  // --- 1. 背景嘗試靜默匿名連線（不阻擋登入），並載入後台帳號清單 ---
  useEffect(() => {
    signInAnonymously(auth).catch(() => {});

    const accountsRef = doc(db, 'artifacts', APP_ID, 'public', 'data', 'system', 'accounts');
    const unsub = onSnapshot(
      accountsRef,
      (snap) => {
        if (snap.exists() && Array.isArray(snap.data().list) && snap.data().list.length > 0) {
          let list = snap.data().list;
          // 若既有資料庫尚未建立獨立測試帳號 test，自動補上一次（不會影響 admin 原本密碼）
          if (!snap.data().testAccountSeeded && !list.some((a) => a.username === 'test')) {
            list = [...list, { username: 'test', password: '123456', name: '測試老師', role: 'teacher' }];
            setDoc(accountsRef, { list, testAccountSeeded: true, ts: Date.now() }, { merge: true }).catch(() => {});
          }
          setAccounts(list);
          // 嚴格驗證登入簽章（若帳號被刪除、密碼已變更或本機資料遭竄改，立即強制登出）
          setLoggedInUser((prev) => {
            if (!prev) return null;
            const found = list.find((a) => a.username === prev.username);
            if (!found || !prev.authSig || prev.authSig !== makeAuthSig(found.username, found.password)) {
              localStorage.removeItem('rc_current_account');
              return null;
            }
            const safeUser = {
              username: found.username,
              name: found.name,
              role: found.role,
              authSig: prev.authSig
            };
            localStorage.setItem('rc_current_account', JSON.stringify(safeUser));
            return safeUser;
          });
        } else {
          setAccounts(DEFAULT_ACCOUNTS);
          setDoc(
            accountsRef,
            { list: DEFAULT_ACCOUNTS, testAccountSeeded: true, ts: Date.now() },
            { merge: true }
          ).catch(() => {});
        }
        setAccountsLoaded(true);
      },
      (err) => {
        console.warn('讀取帳號清單異常，使用預設帳號:', err);
        setAccounts(DEFAULT_ACCOUNTS);
        setAccountsLoaded(true);
      }
    );

    const fallbackTimer = setTimeout(() => setAccountsLoaded(true), 3000);
    return () => {
      clearTimeout(fallbackTimer);
      unsub();
    };
  }, []);

  // --- 儲存帳號清單至雲端 ---
  const saveAccountsToCloud = async (newList) => {
    setAccounts(newList);
    setSaveStatus('儲存帳號中...');
    try {
      await setDoc(
        doc(db, 'artifacts', APP_ID, 'public', 'data', 'system', 'accounts'),
        { list: newList, ts: Date.now() },
        { merge: true }
      );
      setSaveStatus('已連線雲端');
      return true;
    } catch (e) {
      console.error('儲存帳號失敗:', e);
      setSaveStatus('儲存失敗');
      setErrorStatus('雲端儲存帳號失敗，請確認網路連線。');
      return false;
    }
  };

  // --- 2. 讀取該老師專屬的設定與屆別列表（依帳號隔離） ---
  useEffect(() => {
    if (!loggedInUser) return;
    const settingsRef = doc(db, 'artifacts', APP_ID, 'public', 'data', 'userSettings', loggedInUser.username);
    const unsub = onSnapshot(
      settingsRef,
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          if (Array.isArray(d.cohorts) && d.cohorts.length > 0) {
            setCohorts(d.cohorts);
            setCurrentCohortId((prev) => {
              if (d.cohorts.some((c) => c.id === prev)) return prev;
              const firstActive = d.cohorts.find((c) => !c.archived) || d.cohorts[0];
              return firstActive.id;
            });
          } else {
            setCohorts(initialCohorts);
            setCurrentCohortId(initialCohorts[0].id);
          }
          if (typeof d.teacherName === 'string' && d.teacherName.trim()) {
            setTeacherName(d.teacherName);
          }
          if (typeof d.noteFontSize === 'number') {
            setNoteFontSize(d.noteFontSize);
          }
          if (typeof d.noteLineHeight === 'number') {
            setNoteLineHeight(d.noteLineHeight);
          }
          if (typeof d.printDate === 'string') {
            setPrintDate(d.printDate);
          }
          if (Array.isArray(d.savedNoteTemplates)) {
            setSavedNoteTemplates(d.savedNoteTemplates);
          }
          if (typeof d.includeCompInTotal === 'boolean') {
            setIncludeCompInTotal(d.includeCompInTotal);
          }
        } else {
          // 新帳號初次登入，建立預設 114入學 03班（703→903）
          const defaultName = loggedInUser.name || '導師';
          setCohorts(initialCohorts);
          setTeacherName(defaultName);
          setCurrentCohortId(initialCohorts[0].id);
          setDoc(
            settingsRef,
            { cohorts: initialCohorts, teacherName: defaultName, ts: Date.now() },
            { merge: true }
          ).catch(() => {});
        }
      },
      (err) => {
        console.error('讀取個人設定失敗:', err);
        setErrorStatus('讀取雲端設定失敗，請確認網路連線與權限。');
      }
    );
    return () => unsub();
  }, [loggedInUser]);

  // 計算當前可見的班級清單（依是否檢視封存班級篩選）
  const visibleCohorts = useMemo(() => {
    const activeList = cohorts.filter((c) => !c.archived);
    if (showArchived) return cohorts;
    return activeList.length > 0 ? activeList : cohorts;
  }, [cohorts, showArchived]);

  const archivedCount = useMemo(() => cohorts.filter((c) => c.archived).length, [cohorts]);

  // 確保選中的班級存在
  const currentCohort = useMemo(() => {
    return cohorts.find((c) => c.id === currentCohortId) || visibleCohorts[0] || cohorts[0] || null;
  }, [cohorts, currentCohortId, visibleCohorts]);

  const activeCohortId = currentCohort?.id || '';

  // 當切換班級時，自動確保 currentSemesterId 屬於該屆別的 6 個學期之一
  const cohortSemesters = currentCohort?.semesters || [];
  const currentSemesterObj = useMemo(() => {
    return cohortSemesters.find((s) => s.id === currentSemesterId) || cohortSemesters[0] || null;
  }, [cohortSemesters, currentSemesterId]);

  useEffect(() => {
    if (currentCohort && cohortSemesters.length > 0) {
      const exists = cohortSemesters.some((s) => s.id === currentSemesterId);
      if (!exists) {
        setCurrentSemesterId(cohortSemesters[0].id);
        setCurrentExamId(cohortSemesters[0].exams?.[0]?.id || 'e1');
        setCompareExamId('AUTO');
      }
    }
  }, [activeCohortId, cohortSemesters, currentSemesterId, currentCohort]);
  // --- 3. 讀取當前屆別班級的學生、三年成績與評語 ---
  useEffect(() => {
    if (!loggedInUser || !activeCohortId) return;
    setIsSyncing(true);
    const timeoutGuard = setTimeout(() => setIsSyncing(false), 5000);
    const cohortDocKey = `${loggedInUser.username}_${activeCohortId}`;
    const cohortRef = doc(db, 'artifacts', APP_ID, 'public', 'data', 'userCohorts', cohortDocKey);

    const unsub = onSnapshot(
      cohortRef,
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setStudentsDB((prev) => ({ ...prev, [activeCohortId]: d.students || [] }));
          setScoresDB((prev) => ({ ...prev, [activeCohortId]: d.scores || {} }));
          setTeacherNotes(d.teacherNotes !== undefined ? d.teacherNotes : defaultTeacherNotes);
        } else {
          setStudentsDB((prev) => ({ ...prev, [activeCohortId]: [] }));
          setScoresDB((prev) => ({ ...prev, [activeCohortId]: {} }));
          setTeacherNotes(defaultTeacherNotes);
        }
        setErrorStatus('');
        setSaveStatus('已連線雲端');
        setIsSyncing(false);
        clearTimeout(timeoutGuard);
      },
      (err) => {
        console.error('讀取班級資料失敗:', err);
        setErrorStatus('讀取雲端班級資料失敗，請確認網路連線。');
        setIsSyncing(false);
        clearTimeout(timeoutGuard);
      }
    );

    return () => {
      clearTimeout(timeoutGuard);
      unsub();
    };
  }, [loggedInUser, activeCohortId]);

  // --- ⚡ 觸發式雲端存檔（班級資料） ---
  const triggerSaveCohortData = (
    cohortId,
    newStudents,
    newScores,
    newNotes,
    immediate = false,
    replaceDoc = false
  ) => {
    if (!loggedInUser || !cohortId) return;
    const payload = {
      students: Array.isArray(newStudents) ? newStudents : [],
      scores: newScores && typeof newScores === 'object' ? newScores : {},
      teacherNotes: typeof newNotes === 'string' ? newNotes : defaultTeacherNotes,
      ts: Date.now()
    };

    const cohortDocKey = `${loggedInUser.username}_${cohortId}`;
    const doSave = async () => {
      setSaveStatus('儲存中...');
      try {
        const ref = doc(db, 'artifacts', APP_ID, 'public', 'data', 'userCohorts', cohortDocKey);
        if (replaceDoc) {
          // 搬移或刪除座號成績鍵值時，整份覆寫文件以避免舊座號殘留
          await setDoc(ref, payload);
        } else {
          await setDoc(ref, payload, { merge: true });
        }
        setSaveStatus('已連線雲端');
        setErrorStatus('');
      } catch (e) {
        console.error('雲端存檔失敗:', e);
        setSaveStatus('儲存失敗');
        setErrorStatus('雲端存檔失敗，請確認網路連線後再試。');
      }
    };

    if (debounceTimers.current[cohortId]) clearTimeout(debounceTimers.current[cohortId]);

    if (immediate) {
      doSave();
    } else {
      setSaveStatus('變更待儲存...');
      debounceTimers.current[cohortId] = setTimeout(doSave, 800);
    }
  };

  // --- ⚡ 儲存個人系統設定（屆別、導師署名、列印日期、備註排版與常用範本） ---
  const saveUserSettings = (newCohorts, newTeacherName = teacherName, immediate = true, extra = {}) => {
    const nextFontSize = extra.noteFontSize !== undefined ? extra.noteFontSize : noteFontSize;
    const nextLineHeight = extra.noteLineHeight !== undefined ? extra.noteLineHeight : noteLineHeight;
    const nextPrintDate = extra.printDate !== undefined ? extra.printDate : printDate;
    const nextTemplates =
      extra.savedNoteTemplates !== undefined ? extra.savedNoteTemplates : savedNoteTemplates;
    const nextIncludeComp =
      extra.includeCompInTotal !== undefined ? extra.includeCompInTotal : includeCompInTotal;
    const payload = {
      cohorts: Array.isArray(newCohorts) && newCohorts.length > 0 ? newCohorts : initialCohorts,
      teacherName: newTeacherName,
      printDate: nextPrintDate,
      noteFontSize: nextFontSize,
      noteLineHeight: nextLineHeight,
      savedNoteTemplates: nextTemplates,
      includeCompInTotal: nextIncludeComp,
      ts: Date.now()
    };

    setCohorts(payload.cohorts);
    setTeacherName(payload.teacherName);
    setPrintDate(nextPrintDate);
    setNoteFontSize(nextFontSize);
    setNoteLineHeight(nextLineHeight);
    setSavedNoteTemplates(nextTemplates);
    setIncludeCompInTotal(nextIncludeComp);

    if (!loggedInUser) return;

    const doSave = async () => {
      setSaveStatus('儲存設定中...');
      try {
        await setDoc(
          doc(db, 'artifacts', APP_ID, 'public', 'data', 'userSettings', loggedInUser.username),
          payload,
          { merge: true }
        );
        setSaveStatus('已連線雲端');
        setErrorStatus('');
      } catch (e) {
        console.error('儲存系統設定失敗:', e);
        setSaveStatus('儲存失敗');
        setErrorStatus('系統設定儲存失敗，請確認網路連線。');
      }
    };

    if (settingsTimer.current) clearTimeout(settingsTimer.current);
    if (immediate) {
      doSave();
    } else {
      setSaveStatus('變更待儲存...');
      settingsTimer.current = setTimeout(doSave, 600);
    }
  };

  // --- 衍生資料計算 ---
  const displayClassName = getDynamicClassName(currentCohort, currentSemesterObj?.year);
  const currentStudents = studentsDB[activeCohortId] || [];
  const exams = currentSemesterObj ? currentSemesterObj.exams || [] : [];

  // 該屆 6 個學期的所有段考（用於跨學期進退步對照）
  const allCohortExamsFlat = useMemo(() => {
    const list = [];
    cohortSemesters.forEach((sem) => {
      const clsName = getDynamicClassName(currentCohort, sem.year);
      (sem.exams || []).forEach((ex) => {
        list.push({
          combinedId: `${sem.id}_${ex.id}`,
          name: `${sem.name}（${clsName}）${ex.name}`
        });
      });
    });
    return list;
  }, [cohortSemesters, currentCohort]);

  const safeCurrentExamId = exams.find((e) => e.id === currentExamId) ? currentExamId : exams[0]?.id || '';
  const safeSemesterId = currentSemesterObj?.id || '';
  const combinedCurrentExamId = `${safeSemesterId}_${safeCurrentExamId}`;

  // 解析實際對照段考（AUTO 時自動抓取出現在目前段考之前、最近一次已有建檔成績的段考）
  const resolvedCompareExamId = useMemo(() => {
    if (compareExamId === 'NONE') return null;
    if (compareExamId && compareExamId !== 'AUTO') {
      return compareExamId !== combinedCurrentExamId ? compareExamId : null;
    }
    const cohortScores = scoresDB[activeCohortId] || {};
    const currIdx = allCohortExamsFlat.findIndex((e) => e.combinedId === combinedCurrentExamId);
    if (currIdx <= 0) return null;
    for (let i = currIdx - 1; i >= 0; i--) {
      const candId = allCohortExamsFlat[i].combinedId;
      const examObj = cohortScores[candId];
      if (examObj && Object.keys(examObj).some((k) => k !== '_lastModified')) {
        return candId;
      }
    }
    return null;
  }, [compareExamId, combinedCurrentExamId, allCohortExamsFlat, scoresDB, activeCohortId]);

  const { currentData, previousData, stats, progressRankings } = useMemo(() => {
    const cohortScores = scoresDB[activeCohortId] || {};
    const curr = calculateDerivedScores(cohortScores[combinedCurrentExamId] || {}, currentStudents, includeCompInTotal);
    const prev = resolvedCompareExamId
      ? calculateDerivedScores(cohortScores[resolvedCompareExamId] || {}, currentStudents, includeCompInTotal)
      : null;
    const st = calculateClassStats(curr.list, highStdRatio);

    const progressList = [];
    const prProgressList = [];
    curr.list.forEach((s) => {
      if (s.hasData && prev && prev.map[s.studentNumber]?.hasData) {
        s.progress = prev.map[s.studentNumber].rank - s.rank;
        s.scoreDiff = s.total - prev.map[s.studentNumber].total;
        s.prevTotal = prev.map[s.studentNumber].total;
        progressList.push({ name: s.studentName, number: s.studentNumber, diff: s.scoreDiff, progress: s.progress });

        const prevPr = prev.map[s.studentNumber].pr;
        if (s.pr !== null && prevPr !== null) {
          s.prDiff = Number((s.pr - prevPr).toFixed(1));
          s.prevPr = prevPr;
          prProgressList.push({
            name: s.studentName,
            number: s.studentNumber,
            prDiff: s.prDiff,
            prevPr,
            currPr: s.pr
          });
        } else {
          s.prDiff = null;
          s.prevPr = null;
        }
      } else {
        s.progress = 0;
        s.scoreDiff = 0;
        s.prevTotal = null;
        s.prDiff = null;
        s.prevPr = null;
      }
      s.rankings = {
        chi: curr.list.filter((o) => o.hasData && o.chi > s.chi).length + 1,
        eng: curr.list.filter((o) => o.hasData && o.eng > s.eng).length + 1,
        math: curr.list.filter((o) => o.hasData && o.math > s.math).length + 1,
        sci: curr.list.filter((o) => o.hasData && o.sci > s.sci).length + 1,
        soc: curr.list.filter((o) => o.hasData && o.soc > s.soc).length + 1,
        comp: s.comp !== null ? curr.list.filter((o) => o.comp !== null && o.comp > s.comp).length + 1 : '-'
      };
    });

    progressList.sort((a, b) => b.diff - a.diff);
    const topImprovers = progressList.filter((p) => p.diff > 0).slice(0, 5);
    const topRegressors = [...progressList]
      .sort((a, b) => a.diff - b.diff)
      .filter((p) => p.diff < 0)
      .slice(0, 5);

    prProgressList.sort((a, b) => b.prDiff - a.prDiff);
    const topPrImprovers = prProgressList.filter((p) => p.prDiff > 0).slice(0, 5);

    const sortedList = [...curr.list];
    if (sortConfig.key === 'number') {
      sortedList.sort((a, b) =>
        sortConfig.direction === 'asc' ? a.studentNumber - b.studentNumber : b.studentNumber - a.studentNumber
      );
    } else if (sortConfig.key === 'rank') {
      sortedList.sort((a, b) => {
        if (!a.hasData) return 1;
        if (!b.hasData) return -1;
        return sortConfig.direction === 'asc' ? a.rank - b.rank : b.rank - a.rank;
      });
    }

    curr.list = sortedList;
    return {
      currentData: curr,
      previousData: prev,
      stats: st,
      progressRankings: { topImprovers, topRegressors, topPrImprovers }
    };
  }, [scoresDB, activeCohortId, combinedCurrentExamId, resolvedCompareExamId, currentStudents, sortConfig, includeCompInTotal, highStdRatio]);

  // 該屆三年已建檔成績概況
  const enteredExamsOverview = useMemo(() => {
    const cohortScores = scoresDB[activeCohortId] || {};
    const overview = [];
    cohortSemesters.forEach((sem) => {
      const clsName = getDynamicClassName(currentCohort, sem.year);
      (sem.exams || []).forEach((ex) => {
        const combId = `${sem.id}_${ex.id}`;
        const examObj = cohortScores[combId];
        if (examObj && Object.keys(examObj).filter((k) => k !== '_lastModified').length > 0) {
          overview.push({
            semesterId: sem.id,
            examId: ex.id,
            className: clsName,
            semesterName: sem.name,
            examName: ex.name,
            lastModified: examObj._lastModified || '未知時間',
            combId
          });
        }
      });
    });
    return overview.reverse();
  }, [scoresDB, activeCohortId, cohortSemesters, currentCohort]);

  // --- 單一學生／全班歷屆（三年）班排與校排進步追蹤計算 ---
  const sortedStudentsForSelect = useMemo(
    () => [...currentStudents].sort((a, b) => a.number - b.number),
    [currentStudents]
  );

  const activeHistoryStudent = useMemo(() => {
    if (sortedStudentsForSelect.length === 0) return null;
    if (historyStudentNum === 'ALL') return null;
    const found = sortedStudentsForSelect.find((s) => String(s.number) === String(historyStudentNum));
    return found || sortedStudentsForSelect[0];
  }, [sortedStudentsForSelect, historyStudentNum]);

  // 預先計算該屆所有已建檔段考的班排與衍生分數，支援全班一鍵連續列印時的高效能渲染
  const cohortDerivedExams = useMemo(() => {
    if (!currentCohort) return [];
    const cohortScores = scoresDB[activeCohortId] || {};
    const cnNumMap = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };
    const result = [];

    cohortSemesters.forEach((sem) => {
      const clsName = getDynamicClassName(currentCohort, sem.year);
      (sem.exams || []).forEach((ex, exIdx) => {
        const combId = `${sem.id}_${ex.id}`;
        const rawExamScores = cohortScores[combId];
        if (!rawExamScores) return;

        const derived = calculateDerivedScores(rawExamScores, currentStudents, includeCompInTotal);
        const cnMatch = ex.name.match(/[一二三四五六]/);
        const digitMatch = ex.name.match(/\d+/);
        const examNo = cnMatch ? cnNumMap[cnMatch[0]] : digitMatch ? digitMatch[0] : exIdx + 1;
        const termNo = sem.term || String(sem.id).split('-')[1] || 1;

        result.push({
          combId,
          semesterId: sem.id,
          examId: ex.id,
          semesterName: sem.name,
          className: clsName,
          examName: ex.name,
          shortLabel: `${sem.year}-${termNo}-${examNo}`,
          derivedMap: derived.map,
          totalStudentsInExam: derived.list.filter((x) => x.hasData).length
        });
      });
    });

    return result;
  }, [currentCohort, cohortSemesters, scoresDB, activeCohortId, currentStudents, includeCompInTotal]);

  const historyRenderList = useMemo(() => {
    if (sortedStudentsForSelect.length === 0) return [];
    const targets =
      historyStudentNum === 'ALL'
        ? sortedStudentsForSelect
        : activeHistoryStudent
        ? [activeHistoryStudent]
        : [];
    return targets.map((stu) => ({
      stu,
      ...buildStudentHistoryData(stu.number, cohortDerivedExams)
    }));
  }, [historyStudentNum, sortedStudentsForSelect, activeHistoryStudent, cohortDerivedExams]);

  // --- 事件處理：成績輸入、貼上、鍵盤導覽、排序、匯出 ---
  const formatNow = () => {
    const now = new Date();
    return `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  };

  const handleScoreChange = (studentNumber, field, value) => {
    if (currentCohort?.locked) return;
    setScoresDB((prev) => {
      const cohortScores = JSON.parse(JSON.stringify(prev[activeCohortId] || {}));
      if (!cohortScores[combinedCurrentExamId]) cohortScores[combinedCurrentExamId] = {};
      if (!cohortScores[combinedCurrentExamId][studentNumber]) cohortScores[combinedCurrentExamId][studentNumber] = {};

      cohortScores[combinedCurrentExamId][studentNumber][field] = value === '' ? '' : Number(value);
      cohortScores[combinedCurrentExamId]._lastModified = formatNow();

      triggerSaveCohortData(activeCohortId, studentsDB[activeCohortId] || [], cohortScores, teacherNotes);
      return { ...prev, [activeCohortId]: cohortScores };
    });
  };

  const handlePaste = (e, startRowIdx, startColKey) => {
    e.preventDefault();
    if (currentCohort?.locked) return;
    const pasteData = e.clipboardData.getData('text');
    if (!pasteData) return;
    const rows = pasteData.split(/\r?\n/);

    setScoresDB((prev) => {
      const cohortScores = JSON.parse(JSON.stringify(prev[activeCohortId] || {}));
      if (!cohortScores[combinedCurrentExamId]) cohortScores[combinedCurrentExamId] = {};

      const sortedStudents = [...currentData.list].sort((a, b) => a.studentNumber - b.studentNumber);
      rows.forEach((row, rOffset) => {
        if (row.trim() === '') return;
        const cols = row.split(/\t/);
        const targetRowIdx = startRowIdx + rOffset;
        if (targetRowIdx >= sortedStudents.length) return;

        const studentNum = sortedStudents[targetRowIdx].studentNumber;
        if (!cohortScores[combinedCurrentExamId][studentNum]) cohortScores[combinedCurrentExamId][studentNum] = {};

        const startColIdx = inputCols.findIndex((c) => c.k === startColKey);
        cols.forEach((colVal, cOffset) => {
          const targetColIdx = startColIdx + cOffset;
          if (targetColIdx >= inputCols.length) return;
          const colKey = inputCols[targetColIdx].k;
          const numVal = colVal.trim();
          cohortScores[combinedCurrentExamId][studentNum][colKey] = numVal === '' ? '' : Number(numVal);
        });
      });

      cohortScores[combinedCurrentExamId]._lastModified = formatNow();
      triggerSaveCohortData(activeCohortId, studentsDB[activeCohortId] || [], cohortScores, teacherNotes, true);
      return { ...prev, [activeCohortId]: cohortScores };
    });
  };

  const handleKeyDown = (e, rIdx, colKey) => {
    // 防止 Windows 中文輸入法（IME）組字按 Enter 時誤觸換行
    if (e.nativeEvent?.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const nextInput = document.querySelector(`input[data-row="${rIdx + 1}"][data-col="${colKey}"]`);
      if (nextInput) {
        nextInput.focus();
        nextInput.select();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevInput = document.querySelector(`input[data-row="${rIdx - 1}"][data-col="${colKey}"]`);
      if (prevInput) {
        prevInput.focus();
        prevInput.select();
      }
    }
  };

  const handleNotesChange = (e) => {
    if (currentCohort?.locked) return;
    const val = e.target.value;
    setTeacherNotes(val);
    triggerSaveCohortData(activeCohortId, studentsDB[activeCohortId] || [], scoresDB[activeCohortId] || {}, val);
  };

  // 留存目前備註為常用範本（下次可直接沿用）
  const handleSaveNoteTemplate = () => {
    if (!teacherNotes.trim()) return;
    showPrompt('請輸入常用備註範本名稱（例如：第一次段考通用版）：', '', (val) => {
      const title = val.trim();
      if (!title) return;
      const newTpl = {
        id: `tpl_${Date.now()}`,
        title,
        content: teacherNotes,
        updatedAt: formatNow()
      };
      saveUserSettings(cohorts, teacherName, true, {
        savedNoteTemplates: [newTpl, ...savedNoteTemplates]
      });
    });
  };

  const handleApplyNoteTemplate = (tpl) => {
    setTeacherNotes(tpl.content);
    triggerSaveCohortData(activeCohortId, studentsDB[activeCohortId] || [], scoresDB[activeCohortId] || {}, tpl.content, true);
  };

  const handleDeleteNoteTemplate = (tpl) => {
    showConfirm(`確定刪除常用備註範本「${tpl.title}」嗎？`, () => {
      saveUserSettings(cohorts, teacherName, true, {
        savedNoteTemplates: savedNoteTemplates.filter((t) => t.id !== tpl.id)
      });
    });
  };

  // 將目前備註一次套用至所有現役班級
  const handleApplyNotesToAllCohorts = () => {
    const activeCohorts = cohorts.filter((c) => !c.archived);
    if (activeCohorts.length <= 1) return;
    showConfirm(
      `確定要將目前的備註內容，一次套用到全部 ${activeCohorts.length} 個現役班級嗎？`,
      async () => {
        if (!loggedInUser) return;
        setSaveStatus('套用至所有班級中...');
        try {
          await Promise.all(
            activeCohorts.map((c) =>
              setDoc(
                doc(db, 'artifacts', APP_ID, 'public', 'data', 'userCohorts', `${loggedInUser.username}_${c.id}`),
                { teacherNotes, ts: Date.now() },
                { merge: true }
              )
            )
          );
          setSaveStatus('已套用至所有班級');
        } catch (e) {
          console.error('套用備註失敗:', e);
          setSaveStatus('套用失敗');
          setErrorStatus('套用備註至其他班級失敗，請確認網路連線。');
        }
      }
    );
  };

  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') direction = 'desc';
    setSortConfig({ key, direction });
  };

  const exportToCSV = () => {
    const escapeCell = (val) => {
      const str = val === null || val === undefined ? '' : String(val);
      return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const header = [
      '座號',
      '姓名',
      '國文(選)',
      '國文(手)',
      '英文(選)',
      '英文(手)',
      '數學',
      '自然',
      '社會',
      '作文',
      includeCompInTotal ? '總分(含作文)' : '五科總分',
      '五科平均',
      '班排',
      '校排',
      'PR值'
    ].join(',');
    const rows = currentData.list.map((s) => {
      const r = s.raw;
      return [
        s.studentNumber,
        s.studentName,
        r.chi_choice ?? '',
        r.chi_written ?? '',
        r.eng_choice ?? '',
        r.eng_written ?? '',
        r.math ?? '',
        r.sci ?? '',
        r.soc ?? '',
        r.comp ?? '',
        s.hasData ? s.total : '',
        s.hasData ? s.avg : '',
        s.hasData ? s.rank : '',
        r.school_rank ?? '',
        r.pr ?? ''
      ]
        .map(escapeCell)
        .join(',');
    });
    // 使用 Blob + UTF-8 BOM，避免 Windows Excel 開啟中文姓名時亂碼或截斷
    const blob = new Blob(['\uFEFF' + [header, ...rows].join('\r\n')], {
      type: 'text/csv;charset=utf-8;'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${safeSemesterId}_${displayClassName}_${safeCurrentExamId}成績表.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // --- 跨班計算同學年度入學之「暫定校排 / 暫定PR」（所有老師皆可使用，非管理員檢視總榜時自動隱碼他班姓名） ---
  const provisionalKey = `${currentCohort?.entryYear || ''}_${combinedCurrentExamId}_${includeCompInTotal}`;
  const activeProvisionalRank =
    provisionalRankData?.key === provisionalKey ? provisionalRankData : null;

  const handleCalcProvisionalSchoolRank = async () => {
    if (!loggedInUser || !currentCohort || !currentSemesterObj) return;
    setIsCalcProvisional(true);
    setErrorStatus('');
    try {
      const targetEntryYear = Number(currentCohort.entryYear);
      const targetExamObj = exams.find((e) => e.id === safeCurrentExamId);
      const targetExamName = targetExamObj?.name || '';
      const validAccounts = (accounts || []).filter((acc) => acc.username && acc.username !== 'test');

      const allRankedEntries = [];
      const classSummaries = [];
      const classBundles = {};
      const allGradeValidStudents = [];

      const calcAvgForList = (list, getter) => {
        if (!list || list.length === 0) return null;
        const sum = list.reduce((acc, item) => acc + getter(item), 0);
        return Number((sum / list.length).toFixed(1));
      };

      const calcTopAvgForList = (list, getter) => {
        if (!list || list.length === 0) return null;
        const sorted = list.map(getter).sort((a, b) => b - a);
        const topCount = Math.max(1, Math.ceil(sorted.length * highStdRatio));
        const topSum = sorted.slice(0, topCount).reduce((acc, cur) => acc + cur, 0);
        return Number((topSum / topCount).toFixed(1));
      };

      await Promise.all(
        validAccounts.map(async (acc) => {
          try {
            const settingsSnap = await getDoc(
              doc(db, 'artifacts', APP_ID, 'public', 'data', 'userSettings', acc.username)
            );
            if (!settingsSnap.exists()) return;
            const userCohortsList = settingsSnap.data()?.cohorts;
            if (!Array.isArray(userCohortsList)) return;

            // 找出與目前檢視班級「同學年度入學」且未封存的班級
            const matchedCohorts = userCohortsList.filter(
              (c) => Number(c.entryYear) === targetEntryYear && !c.archived
            );

            await Promise.all(
              matchedCohorts.map(async (cohort) => {
                try {
                  const cohortSnap = await getDoc(
                    doc(db, 'artifacts', APP_ID, 'public', 'data', 'userCohorts', `${acc.username}_${cohort.id}`)
                  );
                  if (!cohortSnap.exists()) return;
                  const cData = cohortSnap.data();
                  const cStudents = Array.isArray(cData.students) ? cData.students : [];
                  const cScores = cData.scores && typeof cData.scores === 'object' ? cData.scores : {};
                  if (cStudents.length === 0) return;

                  // 優先以相同學期與段考 ID 對應；若該班段考為自訂 ID，則以同年度學期＋相同段考名稱對應
                  let rawExamScores = cScores[combinedCurrentExamId];
                  if (!rawExamScores && targetExamName) {
                    const matchedSem = (cohort.semesters || []).find((s) => s.id === safeSemesterId);
                    const matchedEx = (matchedSem?.exams || []).find((e) => e.name === targetExamName);
                    if (matchedSem && matchedEx) {
                      rawExamScores = cScores[`${matchedSem.id}_${matchedEx.id}`];
                    }
                  }
                  if (!rawExamScores) return;

                  const derived = calculateDerivedScores(rawExamScores, cStudents, includeCompInTotal);
                  const validList = derived.list.filter((s) => s.hasData);
                  if (validList.length === 0) return;

                  validList.forEach((s) => allGradeValidStudents.push(s));

                  const clsName = getDynamicClassName(cohort, currentSemesterObj.year);
                  const isCurrentViewingClass =
                    acc.username === loggedInUser.username && cohort.id === activeCohortId;
                  const avgTotal = (
                    validList.reduce((sum, s) => sum + s.avg, 0) / validList.length
                  ).toFixed(1);

                  const compValidInClass = validList.filter((s) => s.comp !== null);
                  const subjectAvgs = {
                    chi_choice: calcAvgForList(validList, (s) => Number(s.raw.chi_choice) || 0),
                    chi_written: calcAvgForList(validList, (s) => Number(s.raw.chi_written) || 0),
                    chi: calcAvgForList(validList, (s) => s.chi),
                    eng_choice: calcAvgForList(validList, (s) => Number(s.raw.eng_choice) || 0),
                    eng_written: calcAvgForList(validList, (s) => Number(s.raw.eng_written) || 0),
                    eng: calcAvgForList(validList, (s) => s.eng),
                    math: calcAvgForList(validList, (s) => s.math),
                    sci: calcAvgForList(validList, (s) => s.sci),
                    soc: calcAvgForList(validList, (s) => s.soc),
                    comp: calcAvgForList(compValidInClass, (s) => Number(s.comp) || 0),
                    avg: calcAvgForList(validList, (s) => s.avg),
                    total: calcAvgForList(validList, (s) => s.total)
                  };

                  // 計算該班該科排名與前一次段考對照，供管理員直接點開檢視該生完整成績單
                  derived.list.forEach((stItem) => {
                    stItem.rankings = {
                      chi: derived.list.filter((o) => o.hasData && o.chi > stItem.chi).length + 1,
                      eng: derived.list.filter((o) => o.hasData && o.eng > stItem.eng).length + 1,
                      math: derived.list.filter((o) => o.hasData && o.math > stItem.math).length + 1,
                      sci: derived.list.filter((o) => o.hasData && o.sci > stItem.sci).length + 1,
                      soc: derived.list.filter((o) => o.hasData && o.soc > stItem.soc).length + 1,
                      comp:
                        stItem.comp !== null
                          ? derived.list.filter((o) => o.comp !== null && o.comp > stItem.comp).length + 1
                          : '-'
                    };
                  });

                  let prevDerived = null;
                  const flatCohortExams = [];
                  (cohort.semesters || []).forEach((semItem) => {
                    (semItem.exams || []).forEach((exItem) => {
                      flatCohortExams.push(`${semItem.id}_${exItem.id}`);
                    });
                  });
                  const usedCombId =
                    cScores[combinedCurrentExamId]
                      ? combinedCurrentExamId
                      : flatCohortExams.find((cid) => {
                          const sMatch = (cohort.semesters || []).find((s) => s.id === safeSemesterId);
                          const eMatch = (sMatch?.exams || []).find((e) => e.name === targetExamName);
                          return sMatch && eMatch && cid === `${sMatch.id}_${eMatch.id}`;
                        }) || combinedCurrentExamId;
                  const usedIdx = flatCohortExams.indexOf(usedCombId);
                  for (let i = usedIdx - 1; i >= 0; i--) {
                    const prevCand = cScores[flatCohortExams[i]];
                    if (prevCand && Object.keys(prevCand).some((k) => k !== '_lastModified')) {
                      prevDerived = calculateDerivedScores(prevCand, cStudents, includeCompInTotal);
                      break;
                    }
                  }
                  if (prevDerived) {
                    derived.list.forEach((stItem) => {
                      if (stItem.hasData && prevDerived.map[stItem.studentNumber]?.hasData) {
                        stItem.progress = prevDerived.map[stItem.studentNumber].rank - stItem.rank;
                      } else {
                        stItem.progress = 0;
                      }
                    });
                  }

                  const bundleKey = `${acc.username}_${cohort.id}`;
                  const uSettings = settingsSnap.data() || {};
                  classBundles[bundleKey] = {
                    className: clsName,
                    semesterName: currentSemesterObj.name,
                    examName: targetExamName,
                    currentData: derived,
                    previousData: prevDerived,
                    stats: calculateClassStats(derived.list, highStdRatio),
                    teacherNotes:
                      cData.teacherNotes !== undefined ? cData.teacherNotes : defaultTeacherNotes,
                    teacherName: uSettings.teacherName || acc.name || acc.username,
                    printDate: uSettings.printDate || printDate,
                    noteFontSize: typeof uSettings.noteFontSize === 'number' ? uSettings.noteFontSize : 13,
                    noteLineHeight:
                      typeof uSettings.noteLineHeight === 'number' ? uSettings.noteLineHeight : 1.4
                  };

                  classSummaries.push({
                    key: bundleKey,
                    className: clsName,
                    teacherName: uSettings.teacherName || acc.name || acc.username,
                    username: acc.username,
                    count: validList.length,
                    avg: avgTotal,
                    subjectAvgs,
                    subjectRanks: {},
                    isCurrent: isCurrentViewingClass
                  });

                  validList.forEach((s) => {
                    allRankedEntries.push({
                      uid: `${acc.username}_${cohort.id}_${s.studentNumber}`,
                      bundleKey,
                      username: acc.username,
                      cohortId: cohort.id,
                      className: clsName,
                      isCurrent: isCurrentViewingClass,
                      studentNumber: s.studentNumber,
                      studentName: s.studentName,
                      total: s.total,
                      avg: s.avg,
                      classRank: s.rank
                    });
                  });
                } catch (err) {
                  console.warn('讀取班級成績略過:', acc.username, cohort.id, err);
                }
              })
            );
          } catch (err) {
            console.warn('讀取老師設定略過:', acc.username, err);
          }
        })
      );

      // 依總分由高到低排序並計算暫定校排（同分同名次）與暫定 PR
      allRankedEntries.sort((a, b) => b.total - a.total || b.avg - a.avg);
      const totalCount = allRankedEntries.length;
      const myClassMap = {};

      allRankedEntries.forEach((entry, idx) => {
        const schoolRank =
          idx > 0 && entry.total === allRankedEntries[idx - 1].total
            ? allRankedEntries[idx - 1].schoolRank
            : idx + 1;
        const pr =
          totalCount > 0
            ? Math.max(1, Math.min(99, Math.round(((totalCount - schoolRank) / totalCount) * 100)))
            : 1;
        entry.schoolRank = schoolRank;
        entry.pr = pr;
        if (entry.isCurrent) {
          myClassMap[entry.studentNumber] = { schoolRank, pr };
        }
      });

      classSummaries.sort((a, b) => a.className.localeCompare(b.className, 'zh-Hant'));

      // 計算全年級各科總平均與全年級高標
      const compValidInGrade = allGradeValidStudents.filter((s) => s.comp !== null);
      const gradeSubjectAvgs = {
        chi_choice: calcAvgForList(allGradeValidStudents, (s) => Number(s.raw.chi_choice) || 0),
        chi_written: calcAvgForList(allGradeValidStudents, (s) => Number(s.raw.chi_written) || 0),
        chi: calcAvgForList(allGradeValidStudents, (s) => s.chi),
        eng_choice: calcAvgForList(allGradeValidStudents, (s) => Number(s.raw.eng_choice) || 0),
        eng_written: calcAvgForList(allGradeValidStudents, (s) => Number(s.raw.eng_written) || 0),
        eng: calcAvgForList(allGradeValidStudents, (s) => s.eng),
        math: calcAvgForList(allGradeValidStudents, (s) => s.math),
        sci: calcAvgForList(allGradeValidStudents, (s) => s.sci),
        soc: calcAvgForList(allGradeValidStudents, (s) => s.soc),
        comp: calcAvgForList(compValidInGrade, (s) => Number(s.comp) || 0),
        avg: calcAvgForList(allGradeValidStudents, (s) => s.avg),
        total: calcAvgForList(allGradeValidStudents, (s) => s.total)
      };

      const gradeSubjectHighStd = {
        chi_choice: calcTopAvgForList(allGradeValidStudents, (s) => Number(s.raw.chi_choice) || 0),
        chi_written: calcTopAvgForList(allGradeValidStudents, (s) => Number(s.raw.chi_written) || 0),
        chi: calcTopAvgForList(allGradeValidStudents, (s) => s.chi),
        eng_choice: calcTopAvgForList(allGradeValidStudents, (s) => Number(s.raw.eng_choice) || 0),
        eng_written: calcTopAvgForList(allGradeValidStudents, (s) => Number(s.raw.eng_written) || 0),
        eng: calcTopAvgForList(allGradeValidStudents, (s) => s.eng),
        math: calcTopAvgForList(allGradeValidStudents, (s) => s.math),
        sci: calcTopAvgForList(allGradeValidStudents, (s) => s.sci),
        soc: calcTopAvgForList(allGradeValidStudents, (s) => s.soc),
        comp: calcTopAvgForList(compValidInGrade, (s) => Number(s.comp) || 0),
        avg: calcTopAvgForList(allGradeValidStudents, (s) => s.avg),
        total: calcTopAvgForList(allGradeValidStudents, (s) => s.total)
      };

      // 計算各班在每一科的年級排名
      const compareKeys = [
        'chi_choice',
        'chi_written',
        'chi',
        'eng_choice',
        'eng_written',
        'eng',
        'math',
        'sci',
        'soc',
        'comp',
        'avg',
        'total'
      ];
      compareKeys.forEach((subKey) => {
        const rankedClasses = classSummaries
          .filter((cs) => cs.subjectAvgs[subKey] !== null && cs.subjectAvgs[subKey] !== undefined)
          .sort((a, b) => b.subjectAvgs[subKey] - a.subjectAvgs[subKey]);
        rankedClasses.forEach((cs, idx) => {
          const rankVal =
            idx > 0 && cs.subjectAvgs[subKey] === rankedClasses[idx - 1].subjectAvgs[subKey]
              ? rankedClasses[idx - 1].subjectRanks[subKey].rank
              : idx + 1;
          cs.subjectRanks[subKey] = { rank: rankVal, totalClasses: rankedClasses.length };
        });
      });

      const currentClassSummary = classSummaries.find((cs) => cs.isCurrent) || null;

      setProvisionalRankData({
        key: provisionalKey,
        entryYear: targetEntryYear,
        semesterName: currentSemesterObj.name,
        examName: targetExamName,
        totalCount,
        classSummaries,
        currentClassSummary,
        gradeSubjectAvgs,
        gradeSubjectHighStd,
        classBundles,
        myClassMap,
        allRanked: allRankedEntries,
        updatedAt: formatNow()
      });
    } catch (err) {
      console.error('計算年級暫定校排失敗:', err);
      setErrorStatus('計算年級暫定校排失敗，請確認網路連線後再試。');
    } finally {
      setIsCalcProvisional(false);
    }
  };

  const exportProvisionalRankCSV = () => {
    if (!activeProvisionalRank) return;
    const escapeCell = (val) => {
      const str = val === null || val === undefined ? '' : String(val);
      return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const rowsToExport = isAdminView
      ? activeProvisionalRank.allRanked
      : activeProvisionalRank.allRanked.filter((r) => r.isCurrent);
    const header = [
      '暫定校排',
      '暫定PR',
      '班級',
      '座號',
      '姓名',
      includeCompInTotal ? '總分(含作文)' : '五科總分',
      '五科平均',
      '班排'
    ].join(',');
    const rows = rowsToExport.map((r) =>
      [
        r.schoolRank,
        r.pr,
        r.className,
        r.studentNumber,
        r.studentName,
        r.total,
        r.avg,
        r.classRank
      ]
        .map(escapeCell)
        .join(',')
    );
    const blob = new Blob(['\uFEFF' + [header, ...rows].join('\r\n')], {
      type: 'text/csv;charset=utf-8;'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `${activeProvisionalRank.entryYear}入學_${safeSemesterId}_${activeProvisionalRank.examName}_${
        isAdminView ? '暫定校排總榜' : `${displayClassName}暫定校排`
      }.csv`
    );
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // --- 事件處理：屆別班級管理、封存、段考設定 ---
  const handleCreateCohort = (e) => {
    e.preventDefault();
    const yearNum = parseInt(newCohortModal.entryYear, 10);
    const orderStr = newCohortModal.classOrder.trim();
    if (isNaN(yearNum) || yearNum < 100 || yearNum > 200 || !orderStr) return;

    const newCohort = createCohortObject(yearNum, orderStr);
    const updated = [...cohorts, newCohort];
    saveUserSettings(updated, teacherName, true);
    setCurrentCohortId(newCohort.id);
    setCurrentSemesterId(newCohort.semesters[0].id);
    setCurrentExamId('e1');
    setCompareExamId('AUTO');
    setNewCohortModal({ isOpen: false, entryYear: String(yearNum), classOrder: '' });
  };

  const handleToggleArchiveCohort = (cohort) => {
    const nextArchived = !cohort.archived;
    const updated = cohorts.map((c) => (c.id === cohort.id ? { ...c, archived: nextArchived } : c));
    saveUserSettings(updated, teacherName, true);
    if (nextArchived && !showArchived && cohort.id === activeCohortId) {
      const anotherActive = updated.find((c) => !c.archived);
      if (anotherActive) setCurrentCohortId(anotherActive.id);
    }
  };

  // 切換班級「鎖定防誤改」狀態（鎖定後僅供檢視與列印，防止誤改成績與名單）
  const handleToggleLockCohort = (cohort) => {
    const nextLocked = !cohort.locked;
    const updated = cohorts.map((c) => (c.id === cohort.id ? { ...c, locked: nextLocked } : c));
    saveUserSettings(updated, teacherName, true);
  };

  const handleDeleteCohort = (cohort) => {
    if (cohorts.length <= 1) {
      showConfirm('系統至少需要保留一個班級屆別，建議直接新增新班級後再封存舊班級。', null);
      return;
    }
    showConfirm(
      `確定永久移除「${getCohortRangeLabel(cohort)}」嗎？\n（若只是學生畢業，建議點選「封存」即可保留三年成績紀錄）`,
      () => {
        const remaining = cohorts.filter((c) => c.id !== cohort.id);
        saveUserSettings(remaining, teacherName, true);
        if (activeCohortId === cohort.id && remaining.length > 0) {
          setCurrentCohortId(remaining[0].id);
        }
      }
    );
  };

  const handleAddExamToSemester = (semId) => {
    showPrompt('請輸入新段考名稱（例如：第四次段考、模擬考）：', '', (val) => {
      const name = val.trim();
      if (!name || !currentCohort) return;
      const updated = cohorts.map((c) =>
        c.id === currentCohort.id
          ? {
              ...c,
              semesters: c.semesters.map((s) =>
                s.id === semId ? { ...s, exams: [...s.exams, { id: `ex_${Date.now()}`, name }] } : s
              )
            }
          : c
      );
      saveUserSettings(updated, teacherName, true);
    });
  };

  const handleEditExamName = (semId, exId, newName) => {
    if (!currentCohort) return;
    const updated = cohorts.map((c) =>
      c.id === currentCohort.id
        ? {
            ...c,
            semesters: c.semesters.map((s) =>
              s.id === semId
                ? { ...s, exams: s.exams.map((e) => (e.id === exId ? { ...e, name: newName } : e)) }
                : s
            )
          }
        : c
    );
    saveUserSettings(updated, teacherName, false);
  };

  const handleRemoveExam = (semId, exId) => {
    if (!currentCohort) return;
    showConfirm('確定刪除此段考項目嗎？', () => {
      const updated = cohorts.map((c) =>
        c.id === currentCohort.id
          ? {
              ...c,
              semesters: c.semesters.map((s) =>
                s.id === semId ? { ...s, exams: s.exams.filter((e) => e.id !== exId) } : s
              )
            }
          : c
      );
      saveUserSettings(updated, teacherName, true);
    });
  };

  const handleBatchImportStudents = () => {
    if (currentCohort?.locked) return;
    if (!batchImportText.trim() || !activeCohortId) return;
    // 完整相容 Windows (\r\n) 與 Mac (\n) 換行，並處理 Excel Tab 分隔與全形空白
    const lines = batchImportText.replace(/[\u200B-\u200D\uFEFF]/g, '').trim().split(/\r?\n/);
    const newStudents = [];
    lines.forEach((line, idx) => {
      const cleanedLine = line.replace(/\r/g, '').trim();
      if (!cleanedLine) return;
      let numStr = '';
      let nameStr = '';
      if (cleanedLine.includes('\t')) {
        const cols = cleanedLine.split('\t').map((c) => c.trim()).filter(Boolean);
        if (cols.length >= 2) {
          numStr = cols[0];
          nameStr = cols[1].replace(/\u3000/g, '').trim();
        }
      } else {
        const match = cleanedLine.match(/^(\d+)[\s\u3000,，、]+(.+)$/);
        if (match) {
          numStr = match[1];
          nameStr = match[2].replace(/\u3000/g, '').trim();
        }
      }
      const num = parseInt(numStr, 10);
      if (!isNaN(num) && nameStr) {
        newStudents.push({ id: Date.now() + idx, number: num, name: nameStr, gender: num <= 20 ? 'F' : 'M' });
      }
    });
    if (newStudents.length > 0) {
      showConfirm(`解析到 ${newStudents.length} 位學生，確定覆蓋「${displayClassName}」名單？`, () => {
        setStudentsDB((prev) => ({ ...prev, [activeCohortId]: newStudents }));
        triggerSaveCohortData(activeCohortId, newStudents, scoresDB[activeCohortId] || {}, teacherNotes, true);
        setBatchImportText('');
      });
    }
  };

  // 單獨新增一位學生（不會覆蓋原本名單與已輸入的成績）
  const handleAddSingleStudent = (e) => {
    e.preventDefault();
    if (currentCohort?.locked) return;
    if (!activeCohortId) return;
    const num = parseInt(singleStudentForm.number, 10);
    const cleanName = singleStudentForm.name.trim();

    if (isNaN(num) || num <= 0) {
      setStudentFormError('請輸入正確的座號（正整數）。');
      return;
    }
    if (!cleanName) {
      setStudentFormError('請輸入學生姓名。');
      return;
    }

    const existingList = studentsDB[activeCohortId] || [];
    const duplicated = existingList.find((s) => Number(s.number) === num);
    if (duplicated) {
      setStudentFormError(`座號 ${num} 號（${duplicated.name}）已經存在，請確認座號是否重複。`);
      return;
    }

    const newStudent = {
      id: Date.now(),
      number: num,
      name: cleanName,
      gender: singleStudentForm.gender || (num <= 20 ? 'F' : 'M')
    };
    const updatedList = [...existingList, newStudent].sort((a, b) => a.number - b.number);
    setStudentsDB((prev) => ({ ...prev, [activeCohortId]: updatedList }));
    triggerSaveCohortData(activeCohortId, updatedList, scoresDB[activeCohortId] || {}, teacherNotes, true);
    setSingleStudentForm({ number: '', name: '', gender: 'M' });
    setStudentFormError('');
  };

  // 開啟編輯學生資料視窗（修正座號、姓名、性別並可同步搬移歷次成績）
  const openEditStudentModal = (stu) => {
    if (currentCohort?.locked) return;
    setEditStudentModal({
      isOpen: true,
      originalNumber: stu.number,
      number: String(stu.number),
      name: stu.name,
      gender: stu.gender || 'M',
      moveScores: true,
      error: ''
    });
  };

  // 儲存編輯後的學生資料（支援自動搬移或互換歷次段考成績）
  const handleSaveEditStudent = (e) => {
    e.preventDefault();
    if (!activeCohortId) return;

    const oldNum = Number(editStudentModal.originalNumber);
    const newNum = parseInt(editStudentModal.number, 10);
    const cleanName = editStudentModal.name.trim();

    if (isNaN(newNum) || newNum <= 0) {
      setEditStudentModal((prev) => ({ ...prev, error: '請輸入正確的座號（正整數）。' }));
      return;
    }
    if (!cleanName) {
      setEditStudentModal((prev) => ({ ...prev, error: '請輸入學生姓名。' }));
      return;
    }

    const existingList = studentsDB[activeCohortId] || [];
    const conflictStu =
      newNum !== oldNum ? existingList.find((s) => Number(s.number) === newNum) : null;

    // 1. 更新學生名單（若新座號已有人，則自動與該生互換座號）
    const updatedStudents = existingList
      .map((s) => {
        if (Number(s.number) === oldNum) {
          return { ...s, number: newNum, name: cleanName, gender: editStudentModal.gender };
        }
        if (conflictStu && Number(s.number) === newNum) {
          return { ...s, number: oldNum };
        }
        return s;
      })
      .sort((a, b) => a.number - b.number);

    // 2. 依勾選設定決定是否同步搬移／互換該生在所有學期段考中的成績
    const cohortScores = JSON.parse(JSON.stringify(scoresDB[activeCohortId] || {}));
    if (newNum !== oldNum && editStudentModal.moveScores) {
      Object.keys(cohortScores).forEach((combId) => {
        const examObj = cohortScores[combId];
        if (!examObj || typeof examObj !== 'object') return;

        if (conflictStu) {
          const scoreA = examObj[oldNum];
          const scoreB = examObj[newNum];
          if (scoreA !== undefined) examObj[newNum] = scoreA;
          else delete examObj[newNum];

          if (scoreB !== undefined) examObj[oldNum] = scoreB;
          else delete examObj[oldNum];
        } else if (examObj[oldNum] !== undefined) {
          examObj[newNum] = examObj[oldNum];
          delete examObj[oldNum];
        }
      });
    }

    setStudentsDB((prev) => ({ ...prev, [activeCohortId]: updatedStudents }));
    setScoresDB((prev) => ({ ...prev, [activeCohortId]: cohortScores }));

    if (String(selectedStudent) === String(oldNum)) setSelectedStudent(String(newNum));
    if (String(historyStudentNum) === String(oldNum)) setHistoryStudentNum(String(newNum));

    // 使用 replaceDoc = true 確保舊座號鍵值在 Firestore 中一併清除
    triggerSaveCohortData(activeCohortId, updatedStudents, cohortScores, teacherNotes, true, true);
    setEditStudentModal((prev) => ({ ...prev, isOpen: false, error: '' }));
  };

  const handleLogout = () => {
    showConfirm('確定要登出目前帳號嗎？', () => {
      localStorage.removeItem('rc_current_account');
      setLoggedInUser(null);
      setStudentsDB({});
      setScoresDB({});
      setCohorts(initialCohorts);
      setCurrentCohortId(initialCohorts[0].id);
      setProvisionalRankData(null);
      setShowProvisionalModal(false);
      setPreviewAsTeacher(false);
      setActiveTab('scoreDashboard');
    });
  };

  // --- 後台帳號管理：修改個人密碼、新增／重設／刪除老師帳號 ---
  const handleChangeOwnPassword = async (e) => {
    e.preventDefault();
    const cur = ownPasswordForm.current.trim();
    const nxt = ownPasswordForm.next.trim();
    if (!cur || !nxt) return;

    const me = accounts.find((a) => a.username === loggedInUser.username);
    if (!me || me.password !== cur) {
      setAccountMsg('⚠️ 目前密碼輸入不正確。');
      return;
    }
    if (nxt.length < 4) {
      setAccountMsg('⚠️ 新密碼請至少輸入 4 個字元。');
      return;
    }

    const updated = accounts.map((a) => (a.username === loggedInUser.username ? { ...a, password: nxt } : a));
    const ok = await saveAccountsToCloud(updated);
    if (ok) {
      const refreshedUser = {
        ...loggedInUser,
        authSig: makeAuthSig(loggedInUser.username, nxt)
      };
      localStorage.setItem('rc_current_account', JSON.stringify(refreshedUser));
      setLoggedInUser(refreshedUser);
      setOwnPasswordForm({ current: '', next: '' });
      setAccountMsg('✅ 密碼已成功更新！');
      setTimeout(() => setAccountMsg(''), 3000);
    }
  };

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    const uname = newAccountForm.username.trim();
    const pwd = newAccountForm.password.trim();
    const tname = newAccountForm.name.trim() || uname;

    if (!uname || !pwd) return;
    if (!/^[a-zA-Z0-9_-]+$/.test(uname)) {
      setAccountMsg('⚠️ 帳號僅限英文字母、數字、底線或連字號。');
      return;
    }
    if (accounts.some((a) => a.username === uname)) {
      setAccountMsg(`⚠️ 帳號「${uname}」已經存在，請換一個帳號名稱。`);
      return;
    }

    const updated = [...accounts, { username: uname, password: pwd, name: tname, role: 'teacher' }];
    const ok = await saveAccountsToCloud(updated);
    if (ok) {
      setNewAccountForm({ username: '', password: '', name: '' });
      setAccountMsg(`✅ 已成功建立老師帳號「${uname}」！`);
      setTimeout(() => setAccountMsg(''), 3000);
    }
  };

  const handleResetAccountPassword = (acc) => {
    showPrompt(`請輸入「${acc.name}（${acc.username}）」的新密碼：`, '', async (newPwd) => {
      const clean = newPwd.trim();
      if (!clean) return;
      const updated = accounts.map((a) => (a.username === acc.username ? { ...a, password: clean } : a));
      await saveAccountsToCloud(updated);
    });
  };

  const handleDeleteAccount = (acc) => {
    if (acc.username === 'admin') return;
    showConfirm(`確定刪除老師帳號「${acc.name}（${acc.username}）」嗎？刪除後該帳號將無法再登入。`, async () => {
      const updated = accounts.filter((a) => a.username !== acc.username);
      await saveAccountsToCloud(updated);
    });
  };

  // 未登入時顯示單純帳號密碼登入畫面
  if (!loggedInUser) {
    return (
      <AuthScreen
        accounts={accounts}
        accountsLoaded={accountsLoaded}
        onLoginSuccess={(matched) => {
          const safeUser = {
            username: matched.username,
            name: matched.name,
            role: matched.role,
            authSig: makeAuthSig(matched.username, matched.password)
          };
          localStorage.setItem('rc_current_account', JSON.stringify(safeUser));
          setLoggedInUser(safeUser);
          setTeacherName(matched.name || '導師');
        }}
      />
    );
  }

  const cExam = exams.find((e) => e.id === safeCurrentExamId);
  const isAdminView = loggedInUser.role === 'admin' && !previewAsTeacher;

  return (
    <div
      className={`min-h-screen bg-slate-50 font-sans print:bg-white text-slate-800 relative ${
        adminPreviewReportCard ? 'has-admin-preview-print' : ''
      }`}
    >
      <style>{`
        body, input, textarea, select, button, table {
          font-family: "PingFang TC", "Microsoft JhengHei", "Noto Sans TC", -apple-system, BlinkMacSystemFont, sans-serif;
        }
        /* 停用數字輸入框上下微調箭頭，防止滑動或誤觸改變分數 */
        input[type="number"]::-webkit-inner-spin-button,
        input[type="number"]::-webkit-outer-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        input[type="number"] {
          -moz-appearance: textfield;
        }
        @media print { 
          @page { size: A4 landscape; margin: 0; } 
          body, html {
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print { display: none !important; }
          .has-admin-preview-print .main-app-shell { display: none !important; }
          .admin-preview-modal-shell {
            position: static !important;
            inset: auto !important;
            background: white !important;
            padding: 0 !important;
            display: block !important;
            overflow: visible !important;
          }
          .admin-preview-modal-card {
            max-width: none !important;
            max-height: none !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            overflow: visible !important;
          }
          .admin-preview-modal-body {
            padding: 0 !important;
            overflow: visible !important;
          }
          main { max-width: none !important; margin: 0 !important; padding: 0 !important; width: 100% !important; overflow: visible !important; height: auto !important; }
          
          .print-page { 
            width: 297mm !important; 
            max-width: none !important;
            height: 209mm !important; 
            margin: 0 auto !important; 
            padding: 8mm 12mm !important; 
            page-break-after: always !important; 
            box-sizing: border-box !important; 
            background: white !important; 
            overflow: hidden !important; 
            display: flex !important; 
            flex-direction: column !important; 
            border: none !important;
            box-shadow: none !important;
          }
          .print-page:last-child { page-break-after: auto !important; }
          .print-page td, .print-page th { padding: 1px 2px !important; }

          /* 歷次排名追蹤：強制單頁 A4 橫式輸出個人資料，絕不跨頁 */
          .print-history-page {
            width: 297mm !important;
            max-width: none !important;
            height: 209mm !important;
            margin: 0 auto !important;
            padding: 6mm 10mm !important;
            box-sizing: border-box !important;
            background: white !important;
            overflow: hidden !important;
            display: flex !important;
            flex-direction: column !important;
            gap: 6px !important;
            page-break-after: always !important;
            page-break-inside: avoid !important;
          }
          .print-history-page:last-child { page-break-after: auto !important; }
        }
      `}</style>

      {/* 自訂對話框 Modal */}
      {dialog.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[10000] flex items-center justify-center p-4 no-print">
          <div className="bg-white p-6 rounded-2xl shadow-2xl max-w-sm w-full border-t-[6px] border-blue-600">
            <h3 className="text-lg font-black text-slate-800 mb-3">系統確認</h3>
            <p className="text-slate-600 font-bold text-sm mb-4 whitespace-pre-wrap leading-relaxed">
              {dialog.message}
            </p>
            {dialog.type === 'prompt' && (
              <input
                type="text"
                value={dialogInput}
                onChange={(e) => setDialogInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent?.isComposing && e.keyCode !== 229) {
                    const cb = dialog.onConfirm;
                    setDialog({ ...dialog, isOpen: false });
                    if (cb) cb(dialogInput);
                  }
                }}
                className="w-full border-2 border-slate-200 rounded-xl p-3 mb-4 font-bold text-slate-800 outline-none focus:border-blue-500 bg-slate-50"
                autoFocus
              />
            )}
            <div className="flex justify-end space-x-3">
              {dialog.onConfirm && (
                <button
                  onClick={() => setDialog({ ...dialog, isOpen: false })}
                  className="px-4 py-2 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition text-sm"
                >
                  取消
                </button>
              )}
              <button
                onClick={() => {
                  const cb = dialog.onConfirm;
                  setDialog({ ...dialog, isOpen: false });
                  if (cb) cb(dialogInput);
                }}
                className="px-5 py-2 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 transition text-sm shadow-sm"
              >
                確定
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 新增國中屆別班級 Modal */}
      {newCohortModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[10000] flex items-center justify-center p-4 no-print">
          <form
            onSubmit={handleCreateCohort}
            className="bg-white p-6 rounded-2xl shadow-2xl max-w-md w-full border-t-[6px] border-emerald-600"
          >
            <h3 className="text-xl font-black text-slate-800 mb-2">新增國中班級（7–9 年級自動升級）</h3>
            <p className="text-xs font-bold text-slate-500 mb-5">
              系統將自動建立該屆 3 年共 6 個學期，並隨學年度自動升級班名。
            </p>
            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-xs font-black text-slate-600 mb-1">入學學年度（民國年）</label>
                <input
                  type="number"
                  min="100"
                  max="199"
                  value={newCohortModal.entryYear}
                  onChange={(e) => setNewCohortModal({ ...newCohortModal, entryYear: e.target.value })}
                  className="w-full border-2 border-slate-200 rounded-xl px-3 py-2.5 font-black text-slate-800 bg-slate-50 focus:bg-white focus:border-emerald-500 outline-none"
                  placeholder="例如：114"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-black text-slate-600 mb-1">班序（數字或班名）</label>
                <input
                  type="text"
                  value={newCohortModal.classOrder}
                  onChange={(e) => setNewCohortModal({ ...newCohortModal, classOrder: e.target.value })}
                  className="w-full border-2 border-slate-200 rounded-xl px-3 py-2.5 font-black text-slate-800 bg-slate-50 focus:bg-white focus:border-emerald-500 outline-none"
                  placeholder="例如：03 或 忠"
                  required
                />
              </div>
            </div>

            {newCohortModal.entryYear && newCohortModal.classOrder && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 mb-5 text-xs font-bold text-emerald-800">
                <div className="mb-1">✨ 自動升級預覽：</div>
                <div className="flex flex-wrap gap-2">
                  {[0, 1, 2].map((offset) => {
                    const yr = Number(newCohortModal.entryYear) + offset;
                    const previewName = getDynamicClassName(
                      { entryYear: Number(newCohortModal.entryYear), classOrder: newCohortModal.classOrder },
                      yr
                    );
                    return (
                      <span key={offset} className="bg-white px-2.5 py-1 rounded-lg border border-emerald-200">
                        {yr}學年度 → <strong>{previewName}</strong>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setNewCohortModal({ ...newCohortModal, isOpen: false })}
                className="px-4 py-2 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition text-sm"
              >
                取消
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-emerald-600 text-white font-black rounded-xl hover:bg-emerald-700 transition text-sm shadow-sm"
              >
                建立班級
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 編輯學生座號／姓名 Modal（自動搬移或互換歷次成績） */}
      {editStudentModal.isOpen && (() => {
        const parsedNewNum = parseInt(editStudentModal.number, 10);
        const conflictStu =
          !isNaN(parsedNewNum) && parsedNewNum !== Number(editStudentModal.originalNumber)
            ? currentStudents.find((s) => Number(s.number) === parsedNewNum)
            : null;

        return (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[10000] flex items-center justify-center p-4 no-print">
            <form
              onSubmit={handleSaveEditStudent}
              className="bg-white p-6 rounded-2xl shadow-2xl max-w-md w-full border-t-[6px] border-blue-600"
            >
              <h3 className="text-xl font-black text-slate-800 mb-1">
                ✏️ 編輯學生資料（原 {editStudentModal.originalNumber} 號）
              </h3>
              <p className="text-xs font-bold text-slate-500 mb-4">
                修改座號時可自動將該生所有已輸入的段考成績一併搬移，不會遺失資料。
              </p>

              {editStudentModal.error && (
                <div className="mb-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl">
                  ⚠️ {editStudentModal.error}
                </div>
              )}

              <div className="grid grid-cols-3 gap-3 mb-4">
                <div>
                  <label className="block text-xs font-black text-slate-600 mb-1">座號</label>
                  <input
                    type="number"
                    min="1"
                    value={editStudentModal.number}
                    onChange={(e) =>
                      setEditStudentModal((prev) => ({ ...prev, number: e.target.value, error: '' }))
                    }
                    className="w-full border-2 border-slate-200 rounded-xl px-3 py-2 font-black text-slate-800 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
                    required
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-black text-slate-600 mb-1">姓名</label>
                  <input
                    type="text"
                    value={editStudentModal.name}
                    onChange={(e) =>
                      setEditStudentModal((prev) => ({ ...prev, name: e.target.value, error: '' }))
                    }
                    className="w-full border-2 border-slate-200 rounded-xl px-3 py-2 font-black text-slate-800 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
                    required
                  />
                </div>
              </div>

              <div className="mb-4">
                <label className="block text-xs font-black text-slate-600 mb-1">性別</label>
                <select
                  value={editStudentModal.gender}
                  onChange={(e) => setEditStudentModal((prev) => ({ ...prev, gender: e.target.value }))}
                  className="w-full border-2 border-slate-200 rounded-xl px-3 py-2 font-bold text-slate-800 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
                >
                  <option value="M">男</option>
                  <option value="F">女</option>
                </select>
              </div>

              {parsedNewNum !== Number(editStudentModal.originalNumber) && !isNaN(parsedNewNum) && (
                <div className="mb-4 space-y-2.5">
                  <label className="flex items-start gap-2.5 bg-blue-50 border border-blue-200 p-3 rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editStudentModal.moveScores}
                      onChange={(e) =>
                        setEditStudentModal((prev) => ({ ...prev, moveScores: e.target.checked }))
                      }
                      className="mt-0.5 w-4 h-4 accent-blue-600"
                    />
                    <span className="text-xs font-bold text-blue-900 leading-relaxed">
                      同步搬移該生所有已輸入的歷次段考成績（推薦勾選）
                      <span className="block text-[11px] text-blue-600/80 font-medium mt-0.5">
                        若您先前是照「座號順序」貼上成績、只需修正人名對應，可取消勾選此項。
                      </span>
                    </span>
                  </label>

                  {conflictStu && (
                    <div className="bg-amber-50 border border-amber-300 text-amber-900 p-3 rounded-xl text-xs font-bold leading-relaxed">
                      🔄 座號 <strong>{parsedNewNum} 號</strong>目前是「<strong>{conflictStu.name}</strong>
                      」。按下儲存將自動把兩位同學的座號互換（{editStudentModal.originalNumber}號 ↔{' '}
                      {parsedNewNum}號）
                      {editStudentModal.moveScores
                        ? '，並同步互換兩人的歷次成績。'
                        : '，原本各座號格內的成績維持不動。'}
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditStudentModal((prev) => ({ ...prev, isOpen: false, error: '' }))}
                  className="px-4 py-2 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition text-sm"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 text-white font-black rounded-xl hover:bg-blue-700 transition text-sm shadow-sm"
                >
                  儲存變更
                </button>
              </div>
            </form>
          </div>
        );
      })()}

      {/* 全年級暫定校排總榜 Modal */}
      {showProvisionalModal && activeProvisionalRank && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[10000] flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-3xl shadow-2xl max-w-5xl w-full max-h-[85vh] flex flex-col border-t-[6px] border-purple-600 overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex flex-wrap justify-between items-center gap-3 bg-purple-50/40 shrink-0">
              <div>
                <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <span>
                    🏆 {activeProvisionalRank.entryYear}入學{' '}
                    {isAdminView ? '年級暫定校排與各班比較' : `${displayClassName} 暫定校排明細`}
                  </span>
                  <span className="text-xs font-black bg-purple-100 text-purple-800 px-2.5 py-0.5 rounded-full">
                    {isAdminView ? '全年級跨班彙整' : '僅顯示本班學生'}
                  </span>
                </h3>
                <p className="text-xs font-bold text-slate-500 mt-1">
                  {isAdminView
                    ? `${activeProvisionalRank.semesterName} ${activeProvisionalRank.examName}｜共納入 ${activeProvisionalRank.classSummaries.length} 班、${activeProvisionalRank.totalCount} 人（已排除 test 測試帳號）`
                    : `${activeProvisionalRank.semesterName} ${activeProvisionalRank.examName}｜全年級共 ${activeProvisionalRank.totalCount} 人（僅顯示本班同學之暫定校排與 PR）`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isAdminView && (
                  <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setProvisionalModalTab('students')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black transition ${
                        provisionalModalTab === 'students'
                          ? 'bg-purple-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-white'
                      }`}
                    >
                      學生校排總榜
                    </button>
                    <button
                      type="button"
                      onClick={() => setProvisionalModalTab('classes')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black transition ${
                        provisionalModalTab === 'classes'
                          ? 'bg-purple-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-white'
                      }`}
                    >
                      各班各科平均比較
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={exportProvisionalRankCSV}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-black rounded-xl shadow-sm transition"
                >
                  {isAdminView ? '匯出總榜 Excel' : '匯出本班校排 Excel'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowProvisionalModal(false)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black rounded-xl transition"
                >
                  關閉
                </button>
              </div>
            </div>

            <div className="overflow-y-auto flex-1 p-4">
              {!isAdminView || provisionalModalTab === 'students' ? (() => {
                const visibleRankedList = isAdminView
                  ? activeProvisionalRank.allRanked
                  : activeProvisionalRank.allRanked.filter((r) => r.isCurrent);
                return (
                  <table className="w-full text-center text-sm border-collapse">
                    <thead className="bg-slate-100 text-slate-600 font-black sticky top-0">
                      <tr>
                        <th className="p-2.5">暫定校排</th>
                        <th className="p-2.5">暫定PR</th>
                        <th className="p-2.5">班級</th>
                        <th className="p-2.5">座號</th>
                        <th className="p-2.5 text-left">姓名</th>
                        <th className="p-2.5 text-blue-700">{includeCompInTotal ? '總分(含作文)' : '五科總分'}</th>
                        <th className="p-2.5">五科平均</th>
                        <th className="p-2.5">班排</th>
                        {isAdminView && <th className="p-2.5">成績單</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-bold text-slate-700">
                      {visibleRankedList.map((r) => (
                        <tr
                          key={r.uid}
                          className={r.isCurrent ? 'bg-purple-50/60 hover:bg-purple-100/50' : 'hover:bg-slate-50'}
                        >
                          <td className="p-2.5 font-black text-purple-700">{r.schoolRank}</td>
                          <td className="p-2.5 font-black text-purple-600">{r.pr}</td>
                          <td className="p-2.5 font-black text-slate-700">{r.className}</td>
                          <td className="p-2.5">{r.studentNumber}</td>
                          <td className="p-2.5 text-left text-slate-900">{r.studentName}</td>
                          <td className="p-2.5 font-black text-blue-700">{r.total}</td>
                          <td className="p-2.5">{r.avg}</td>
                          <td className="p-2.5">{r.classRank}</td>
                          {isAdminView && (
                            <td className="p-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  const bundle = activeProvisionalRank.classBundles?.[r.bundleKey];
                                  if (bundle) {
                                    setAdminPreviewReportCard({
                                      stu: { number: r.studentNumber, name: r.studentName },
                                      bundle
                                    });
                                  }
                                }}
                                className="px-2.5 py-1 bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 rounded-lg text-xs font-black transition whitespace-nowrap shadow-sm"
                              >
                                📄 查看成績單
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                      {visibleRankedList.length === 0 && (
                        <tr>
                          <td colSpan={isAdminView ? 9 : 8} className="p-8 text-slate-400 font-bold">
                            {isAdminView
                              ? '目前同年級各班尚無此段考的已建檔成績。'
                              : '目前本班尚無此段考的已建檔成績。'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                );
              })() : (
                <div className="overflow-x-auto">
                  <table className="w-full text-center text-xs sm:text-sm border-collapse min-w-[820px]">
                    <thead className="bg-slate-100 text-slate-600 font-black sticky top-0">
                      <tr>
                        <th className="p-2.5 text-left">班級（導師）</th>
                        <th className="p-2.5">人數</th>
                        <th className="p-2.5">國選</th>
                        <th className="p-2.5">國手</th>
                        <th className="p-2.5 bg-slate-200/60 text-slate-800">國文</th>
                        <th className="p-2.5">英選</th>
                        <th className="p-2.5">英手</th>
                        <th className="p-2.5 bg-slate-200/60 text-slate-800">英文</th>
                        <th className="p-2.5">數學</th>
                        <th className="p-2.5">自然</th>
                        <th className="p-2.5">社會</th>
                        <th className="p-2.5">作文</th>
                        <th className="p-2.5 bg-indigo-50 text-indigo-800">五科平均</th>
                        <th className="p-2.5 bg-blue-50 text-blue-800">
                          {includeCompInTotal ? '總分(含作文)' : '五科總分'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-bold text-slate-700">
                      {activeProvisionalRank.classSummaries.map((cs) => {
                        const sa = cs.subjectAvgs || {};
                        return (
                          <tr
                            key={cs.key}
                            className={cs.isCurrent ? 'bg-purple-50/70 font-black' : 'hover:bg-slate-50'}
                          >
                            <td className="p-2.5 text-left text-slate-900 whitespace-nowrap">
                              {cs.className}
                              <span className="ml-1.5 text-xs font-bold text-slate-400">({cs.teacherName})</span>
                              {cs.isCurrent && (
                                <span className="ml-1.5 text-[10px] bg-purple-600 text-white px-1.5 py-0.5 rounded-full">
                                  本班
                                </span>
                              )}
                            </td>
                            <td className="p-2.5">{cs.count}</td>
                            <td className="p-2.5">{sa.chi_choice ?? '-'}</td>
                            <td className="p-2.5">{sa.chi_written ?? '-'}</td>
                            <td className="p-2.5 bg-slate-50 font-black text-slate-900">{sa.chi ?? '-'}</td>
                            <td className="p-2.5">{sa.eng_choice ?? '-'}</td>
                            <td className="p-2.5">{sa.eng_written ?? '-'}</td>
                            <td className="p-2.5 bg-slate-50 font-black text-slate-900">{sa.eng ?? '-'}</td>
                            <td className="p-2.5">{sa.math ?? '-'}</td>
                            <td className="p-2.5">{sa.sci ?? '-'}</td>
                            <td className="p-2.5">{sa.soc ?? '-'}</td>
                            <td className="p-2.5">{sa.comp ?? '-'}</td>
                            <td className="p-2.5 bg-indigo-50/40 font-black text-indigo-700">{sa.avg ?? '-'}</td>
                            <td className="p-2.5 bg-blue-50/40 font-black text-blue-700">{sa.total ?? '-'}</td>
                          </tr>
                        );
                      })}
                      {/* 全年級總平均 */}
                      <tr className="bg-purple-100/70 border-t-2 border-purple-300 font-black text-purple-950">
                        <td className="p-2.5 text-left">📊 全年級總平均</td>
                        <td className="p-2.5">{activeProvisionalRank.totalCount}</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectAvgs?.chi_choice ?? '-'}</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectAvgs?.chi_written ?? '-'}</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectAvgs?.chi ?? '-'}</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectAvgs?.eng_choice ?? '-'}</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectAvgs?.eng_written ?? '-'}</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectAvgs?.eng ?? '-'}</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectAvgs?.math ?? '-'}</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectAvgs?.sci ?? '-'}</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectAvgs?.soc ?? '-'}</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectAvgs?.comp ?? '-'}</td>
                        <td className="p-2.5 text-indigo-800">{activeProvisionalRank.gradeSubjectAvgs?.avg ?? '-'}</td>
                        <td className="p-2.5 text-blue-800">{activeProvisionalRank.gradeSubjectAvgs?.total ?? '-'}</td>
                      </tr>
                      {/* 全年級高標 */}
                      <tr className="bg-amber-50/70 font-black text-amber-950">
                        <td className="p-2.5 text-left">
                          ⭐ 全年級高標（前{highStdRatio === 0.25 ? '25%' : '50%'}）
                        </td>
                        <td className="p-2.5">-</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectHighStd?.chi_choice ?? '-'}</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectHighStd?.chi_written ?? '-'}</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectHighStd?.chi ?? '-'}</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectHighStd?.eng_choice ?? '-'}</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectHighStd?.eng_written ?? '-'}</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectHighStd?.eng ?? '-'}</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectHighStd?.math ?? '-'}</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectHighStd?.sci ?? '-'}</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectHighStd?.soc ?? '-'}</td>
                        <td className="p-2.5">{activeProvisionalRank.gradeSubjectHighStd?.comp ?? '-'}</td>
                        <td className="p-2.5 text-indigo-800">{activeProvisionalRank.gradeSubjectHighStd?.avg ?? '-'}</td>
                        <td className="p-2.5 text-blue-800">{activeProvisionalRank.gradeSubjectHighStd?.total ?? '-'}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 管理員檢視單一學生完整成績單 Modal */}
      {adminPreviewReportCard && (
        <div className="fixed inset-0 bg-slate-900/75 backdrop-blur-sm z-[10010] flex items-center justify-center p-4 admin-preview-modal-shell">
          <div className="bg-slate-100 rounded-3xl shadow-2xl max-w-[1140px] w-full max-h-[92vh] flex flex-col border-t-[6px] border-blue-600 overflow-hidden admin-preview-modal-card">
            <div className="p-4 bg-white border-b border-slate-200 flex flex-wrap justify-between items-center gap-3 shrink-0 no-print">
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-black bg-blue-600 text-white px-2.5 py-1 rounded-full">
                  管理員檢視
                </span>
                <h3 className="text-base font-black text-slate-900">
                  {adminPreviewReportCard.bundle.semesterName} {adminPreviewReportCard.bundle.className}{' '}
                  {adminPreviewReportCard.bundle.examName} — {adminPreviewReportCard.stu.number}號{' '}
                  {adminPreviewReportCard.stu.name}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-black rounded-xl shadow-sm transition"
                >
                  🖨️ 列印此張
                </button>
                <button
                  type="button"
                  onClick={() => setAdminPreviewReportCard(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black rounded-xl transition"
                >
                  關閉
                </button>
              </div>
            </div>
            <div className="overflow-y-auto flex-1 p-4 md:p-6 flex justify-center admin-preview-modal-body">
              <ReportCardView
                stu={adminPreviewReportCard.stu}
                currentData={adminPreviewReportCard.bundle.currentData}
                previousData={adminPreviewReportCard.bundle.previousData}
                stats={adminPreviewReportCard.bundle.stats}
                currentSemesterObj={{ name: adminPreviewReportCard.bundle.semesterName }}
                displayClassName={adminPreviewReportCard.bundle.className}
                cExam={{ name: adminPreviewReportCard.bundle.examName }}
                teacherNotes={adminPreviewReportCard.bundle.teacherNotes}
                teacherName={adminPreviewReportCard.bundle.teacherName}
                printDate={adminPreviewReportCard.bundle.printDate}
                noteFontSize={adminPreviewReportCard.bundle.noteFontSize}
                noteLineHeight={adminPreviewReportCard.bundle.noteLineHeight}
              />
            </div>
          </div>
        </div>
      )}

      {/* 系統載入防護罩 */}
      {isSyncing && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[9999] flex flex-col items-center justify-center no-print">
          <div className="bg-white p-8 rounded-3xl shadow-2xl flex flex-col items-center max-w-sm w-full text-center border-t-8 border-blue-600">
            <div className="animate-spin rounded-full h-14 w-14 border-t-4 border-blue-600 border-b-4 border-blue-100 mb-6"></div>
            <h2 className="text-xl font-black text-slate-800 mb-2">資料同步中...</h2>
            <p className="text-sm font-bold text-slate-500">正在載入您的專屬班級資料</p>
          </div>
        </div>
      )}

      {/* 導覽列 */}
      <nav className="bg-slate-900 text-white shadow-md no-print sticky top-0 z-50 w-full border-b border-slate-800 main-app-shell">
        <div className="w-full px-4 md:px-6 flex flex-wrap items-center justify-between min-h-14 py-2 gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-black text-lg tracking-widest text-emerald-400">成績單系統</span>

            {/* 班級屆別切換（自動顯示該學年度升級後的班名） */}
            <select
              className="bg-slate-800 px-3 py-1.5 rounded-full text-sm font-black text-white border border-slate-700 outline-none"
              value={activeCohortId}
              onChange={(e) => {
                setCurrentCohortId(e.target.value);
                setSelectedStudent('ALL');
              }}
            >
              {visibleCohorts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.archived ? '[已封存] ' : ''}
                  {getCohortRangeLabel(c)}
                </option>
              ))}
            </select>

            {/* 該屆專屬 6 學期切換（切換學年度時，班級名稱自動升級） */}
            <select
              className="bg-slate-800 px-3 py-1.5 rounded-full text-sm font-bold text-emerald-300 border border-slate-700 outline-none"
              value={safeSemesterId}
              onChange={(e) => {
                setCurrentSemesterId(e.target.value);
                const nextSem = cohortSemesters.find((s) => s.id === e.target.value);
                setCurrentExamId(nextSem?.exams?.[0]?.id || 'e1');
              }}
            >
              {cohortSemesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}（{getDynamicClassName(currentCohort, s.year)}）
                </option>
              ))}
            </select>

            {/* 檢視歷屆封存班級快速切換 */}
            {archivedCount > 0 && (
              <button
                onClick={() => setShowArchived(!showArchived)}
                className={`text-xs font-bold px-2.5 py-1 rounded-full border transition ${
                  showArchived
                    ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                    : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-slate-200'
                }`}
              >
                {showArchived ? `顯示封存中 (${archivedCount})` : `檢視歷屆封存 (${archivedCount})`}
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 items-center">
            {[
              { id: 'scoreDashboard', label: '成績總覽' },
              { id: 'scoreInput', label: '輸入成績' },
              { id: 'scorePrint', label: '列印成績單' },
              { id: 'historyAnalysis', label: '歷次排名追蹤' },
              { id: 'studentManagement', label: '名單管理' },
              { id: 'settings', label: '⚙️ 系統設定' }
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-1.5 rounded-lg font-bold flex items-center text-sm transition-all ${
                  activeTab === t.id ? 'bg-blue-600 text-white shadow-md' : 'hover:bg-slate-800 text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}

            <div className="h-5 border-l border-slate-700 mx-1 hidden sm:block"></div>

            {/* 帳號狀態與登出 */}
            <div className="flex items-center gap-2 bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-700">
              <span className="text-xs font-bold text-emerald-300">
                {saveStatus || '已連線'}
              </span>
              {loggedInUser.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !previewAsTeacher;
                    setPreviewAsTeacher(next);
                    if (next) {
                      setAdminPreviewReportCard(null);
                      setProvisionalModalTab('students');
                    }
                  }}
                  title="切換檢視管理員視角或一般非管理員老師的畫面"
                  className={`text-xs font-black px-2.5 py-0.5 rounded-md border transition ${
                    previewAsTeacher
                      ? 'bg-amber-500 text-slate-950 border-amber-400 hover:bg-amber-400'
                      : 'bg-indigo-600/80 text-white border-indigo-400/50 hover:bg-indigo-500'
                  }`}
                >
                  {previewAsTeacher ? '👁️ 一般老師視角' : '👑 管理員視角'}
                </button>
              )}
              <span
                className="text-[11px] text-slate-300 hidden xl:inline max-w-[160px] truncate"
                title="此帳號資料與其他老師完全隔離"
              >
                🔒 {loggedInUser.name}（{loggedInUser.username}）
              </span>
              <button
                onClick={handleLogout}
                className="text-xs font-black text-slate-300 hover:text-rose-400 pl-1.5 border-l border-slate-700 transition"
              >
                登出
              </button>
            </div>
          </div>
        </div>
      </nav>

      <main className="w-full px-4 md:px-6 py-6 h-[calc(100vh-56px)] overflow-y-auto print:h-auto print:p-0 print:overflow-visible relative main-app-shell">
        {loggedInUser.role === 'admin' && previewAsTeacher && (
          <div className="max-w-7xl mx-auto mb-4 bg-indigo-50 border-2 border-indigo-200 text-indigo-900 px-4 py-2.5 rounded-xl text-xs font-bold flex flex-wrap justify-between items-center gap-2 no-print">
            <span>
              👁️ 目前正以「一般非管理員（一般導師）視角」預覽系統畫面（已隱藏老師帳號管理後台與他班成績單檢視按鈕）。
            </span>
            <button
              type="button"
              onClick={() => setPreviewAsTeacher(false)}
              className="bg-indigo-600 text-white px-3 py-1 rounded-lg font-black hover:bg-indigo-700 transition shadow-sm"
            >
              👑 切回管理員視角
            </button>
          </div>
        )}

        {currentCohort?.locked && (
          <div className="max-w-7xl mx-auto mb-4 bg-amber-50 border border-amber-300 text-amber-900 px-4 py-2.5 rounded-xl text-xs font-bold flex flex-wrap justify-between items-center gap-2 no-print">
            <span>
              🔒 「{getCohortRangeLabel(currentCohort)}」目前已啟用防誤改鎖定（僅供檢視與列印，無法修改成績、名單與備註）。
            </span>
            <button
              onClick={() => handleToggleLockCohort(currentCohort)}
              className="bg-white px-3 py-1 rounded-lg border border-amber-300 text-amber-900 font-black hover:bg-amber-100 transition"
            >
              🔓 解除鎖定
            </button>
          </div>
        )}

        {currentCohort?.archived && (
          <div className="max-w-7xl mx-auto mb-4 bg-slate-200/80 border border-slate-300 text-slate-700 px-4 py-2.5 rounded-xl text-xs font-bold flex flex-wrap justify-between items-center gap-2 no-print">
            <span>📦 您目前正在檢視「已畢業封存」的歷屆班級（{getCohortRangeLabel(currentCohort)}），隨時可查閱或列印三年成績單。</span>
            <button
              onClick={() => handleToggleArchiveCohort(currentCohort)}
              className="bg-white px-3 py-1 rounded-lg border border-slate-300 text-slate-800 font-black hover:bg-slate-50"
            >
              取消封存
            </button>
          </div>
        )}

        {errorStatus && (
          <div className="max-w-7xl mx-auto mb-4 bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-xl font-bold flex items-center shadow-sm no-print">
            <span className="mr-2">⚠️</span> {errorStatus}
          </div>
        )}

        {/* ================= 成績總覽 ================= */}
        {activeTab === 'scoreDashboard' && (
          <div className="space-y-6 w-full pb-10 max-w-7xl mx-auto">
            {/* 歷次成績紀錄概況區塊（橫跨該屆 7-9 年級） */}
            <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 no-print flex flex-col">
              <h4 className="font-black text-slate-800 text-sm mb-3 flex items-center">
                <span className="mr-2">📁</span> {getCohortRangeLabel(currentCohort)} 三年已建檔紀錄（共{' '}
                {enteredExamsOverview.length} 次）
              </h4>
              <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto">
                {enteredExamsOverview.length > 0 ? (
                  enteredExamsOverview.map((item, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setCurrentSemesterId(item.semesterId);
                        setCurrentExamId(item.examId);
                      }}
                      className="text-left bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 px-3 py-1.5 rounded-lg text-xs flex flex-col shadow-sm transition"
                    >
                      <span className="font-bold text-blue-700">
                        {item.semesterName}（{item.className}）- {item.examName}
                      </span>
                      <span className="text-slate-500 font-medium mt-0.5">最後修改: {item.lastModified}</span>
                    </button>
                  ))
                ) : (
                  <span className="text-sm text-slate-400 font-bold">目前此屆尚無任何成績紀錄。</span>
                )}
              </div>
            </div>

            {/* 控制列 */}
            <div className="flex flex-wrap justify-between items-center gap-4 bg-white p-4 rounded-2xl shadow-sm border border-slate-200">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-bold text-slate-700 text-sm">檢視考試：</span>
                <select
                  className="border-2 border-slate-200 rounded-xl p-2 text-sm font-black text-blue-800 bg-blue-50 outline-none"
                  value={safeCurrentExamId}
                  onChange={(e) => setCurrentExamId(e.target.value)}
                >
                  {exams.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
                <div className="h-6 border-l-2 border-slate-200 mx-1 hidden sm:block"></div>
                <span className="font-bold text-slate-700 text-sm">進步對照：</span>
                <select
                  className="border-2 border-slate-200 rounded-xl p-2 text-sm font-bold bg-slate-50 outline-none"
                  value={compareExamId}
                  onChange={(e) => setCompareExamId(e.target.value)}
                >
                  <option value="AUTO">
                    自動對照前一次
                    {resolvedCompareExamId
                      ? `（${allCohortExamsFlat.find((e) => e.combinedId === resolvedCompareExamId)?.name || ''}）`
                      : ''}
                  </option>
                  <option value="NONE">無對照</option>
                  {allCohortExamsFlat
                    .filter((e) => e.combinedId !== combinedCurrentExamId)
                    .map((e) => (
                      <option key={e.combinedId} value={e.combinedId}>
                        {e.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 bg-slate-50 border-2 border-slate-200 px-3.5 py-2 rounded-xl cursor-pointer hover:bg-blue-50/50 transition select-none">
                  <input
                    type="checkbox"
                    checked={includeCompInTotal}
                    onChange={(e) =>
                      saveUserSettings(cohorts, teacherName, true, { includeCompInTotal: e.target.checked })
                    }
                    className="w-4 h-4 accent-blue-600"
                  />
                  <span className="text-xs font-black text-slate-700">總分含作文</span>
                </label>
                <button
                  type="button"
                  onClick={handleCalcProvisionalSchoolRank}
                  disabled={isCalcProvisional}
                  className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2.5 rounded-xl font-black text-sm shadow-sm transition disabled:opacity-60"
                >
                  {isCalcProvisional ? '計算中...' : '🏆 計算年級暫定校排'}
                </button>
                <button
                  onClick={exportToCSV}
                  className="bg-white border-2 border-slate-200 text-slate-700 px-5 py-2.5 rounded-xl font-black shadow-sm hover:bg-slate-50 transition"
                >
                  匯出 Excel
                </button>
              </div>
            </div>

            {/* 年級暫定校排彙整資訊列 */}
            {activeProvisionalRank && (
              <div className="bg-purple-50 border-2 border-purple-200 rounded-2xl p-4 shadow-sm flex flex-col gap-3">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-black bg-purple-600 text-white px-2.5 py-1 rounded-full">
                      同年級彙整
                    </span>
                    <span className="font-black text-purple-950 text-sm">
                      {isAdminView
                        ? `${activeProvisionalRank.entryYear}入學 暫定校排已計算（共 ${activeProvisionalRank.classSummaries.length} 班、${activeProvisionalRank.totalCount} 人）`
                        : `${activeProvisionalRank.entryYear}入學 暫定校排已計算（全年級共 ${activeProvisionalRank.totalCount} 人）`}
                    </span>
                    <span className="text-xs font-bold text-purple-600">
                      更新時間：{activeProvisionalRank.updatedAt}（自動排除 test 帳號）
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {isAdminView && (
                      <button
                        type="button"
                        onClick={() => {
                          setProvisionalModalTab('classes');
                          setShowProvisionalModal(true);
                        }}
                        className="text-xs font-black bg-white hover:bg-purple-100 text-purple-800 border border-purple-300 px-3 py-1.5 rounded-xl transition"
                      >
                        📊 各班各科比較
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setProvisionalModalTab('students');
                        setShowProvisionalModal(true);
                      }}
                      className="text-xs font-black bg-purple-600 hover:bg-purple-700 text-white px-3.5 py-1.5 rounded-xl shadow-sm transition"
                    >
                      {isAdminView ? '📋 查看全年級總榜' : '📋 查看本班校排明細'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setProvisionalRankData(null)}
                      className="text-xs font-black bg-white hover:bg-purple-100 text-purple-700 border border-purple-200 px-3 py-1.5 rounded-xl transition"
                    >
                      隱藏
                    </button>
                  </div>
                </div>
                {isAdminView && (
                  <div className="flex flex-wrap gap-1.5">
                    {activeProvisionalRank.classSummaries.map((cs) => (
                      <span
                        key={cs.key}
                        className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${
                          cs.isCurrent
                            ? 'bg-purple-600 text-white border-purple-600'
                            : 'bg-white text-purple-900 border-purple-200'
                        }`}
                      >
                        {cs.className}（{cs.count}人｜均{cs.avg}）
                      </span>
                    ))}
                  </div>
                )}

                {/* 本班 vs. 全年級各科平均比較表（僅限管理員可見） */}
                {isAdminView && (() => {
                  const myAvgs = activeProvisionalRank.currentClassSummary?.subjectAvgs || {};
                  const myRanks = activeProvisionalRank.currentClassSummary?.subjectRanks || {};
                  const gAvgs = activeProvisionalRank.gradeSubjectAvgs || {};
                  const gHigh = activeProvisionalRank.gradeSubjectHighStd || {};
                  const cols = [
                    { k: 'chi_choice', label: '國選' },
                    { k: 'chi_written', label: '國手' },
                    { k: 'chi', label: '國文', bold: true },
                    { k: 'eng_choice', label: '英選' },
                    { k: 'eng_written', label: '英手' },
                    { k: 'eng', label: '英文', bold: true },
                    { k: 'math', label: '數學', bold: true },
                    { k: 'sci', label: '自然', bold: true },
                    { k: 'soc', label: '社會', bold: true },
                    { k: 'comp', label: '作文' },
                    { k: 'avg', label: '五科平均', highlight: 'indigo' },
                    { k: 'total', label: includeCompInTotal ? '總分(含作文)' : '五科總分', highlight: 'blue' }
                  ];

                  return (
                    <div className="bg-white rounded-xl border border-purple-200 overflow-hidden shadow-sm">
                      <div className="px-3.5 py-2 bg-purple-100/60 border-b border-purple-200 flex flex-wrap justify-between items-center gap-2">
                        <span className="text-xs font-black text-purple-950">
                          📊 {displayClassName} vs. 全年級各科平均比較
                        </span>
                        <span className="text-[11px] font-bold text-purple-700">
                          綠色為高於年級平均、紅色為低於年級平均
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-center text-xs border-collapse min-w-[780px]">
                          <thead className="bg-slate-50 text-slate-600 font-black border-b border-slate-200">
                            <tr>
                              <th className="p-2 text-left pl-3 whitespace-nowrap">比較項目</th>
                              {cols.map((c) => (
                                <th
                                  key={c.k}
                                  className={`p-2 whitespace-nowrap ${
                                    c.highlight === 'indigo'
                                      ? 'bg-indigo-50 text-indigo-800'
                                      : c.highlight === 'blue'
                                      ? 'bg-blue-50 text-blue-800'
                                      : c.bold
                                      ? 'text-slate-800'
                                      : ''
                                  }`}
                                >
                                  {c.label}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-bold text-slate-700">
                            <tr className="bg-white">
                              <td className="p-2 text-left pl-3 font-black text-slate-900 whitespace-nowrap">
                                本班平均（{displayClassName}）
                              </td>
                              {cols.map((c) => (
                                <td
                                  key={c.k}
                                  className={`p-2 font-black ${
                                    c.highlight === 'indigo'
                                      ? 'bg-indigo-50/40 text-indigo-700'
                                      : c.highlight === 'blue'
                                      ? 'bg-blue-50/40 text-blue-700'
                                      : 'text-slate-900'
                                  }`}
                                >
                                  {myAvgs[c.k] !== null && myAvgs[c.k] !== undefined ? myAvgs[c.k] : '-'}
                                </td>
                              ))}
                            </tr>
                            <tr className="bg-purple-50/40">
                              <td className="p-2 text-left pl-3 font-black text-purple-900 whitespace-nowrap">
                                全年級平均（{activeProvisionalRank.totalCount}人）
                              </td>
                              {cols.map((c) => (
                                <td key={c.k} className="p-2 text-purple-900">
                                  {gAvgs[c.k] !== null && gAvgs[c.k] !== undefined ? gAvgs[c.k] : '-'}
                                </td>
                              ))}
                            </tr>
                            <tr className="bg-white">
                              <td className="p-2 text-left pl-3 font-black text-slate-700 whitespace-nowrap">
                                本班與年級差距
                              </td>
                              {cols.map((c) => {
                                const mine = myAvgs[c.k];
                                const grade = gAvgs[c.k];
                                if (mine === null || mine === undefined || grade === null || grade === undefined) {
                                  return (
                                    <td key={c.k} className="p-2 text-slate-300">
                                      -
                                    </td>
                                  );
                                }
                                const diff = Number((mine - grade).toFixed(1));
                                return (
                                  <td
                                    key={c.k}
                                    className={`p-2 font-black ${
                                      diff > 0
                                        ? 'text-emerald-600 bg-emerald-50/50'
                                        : diff < 0
                                        ? 'text-rose-600 bg-rose-50/50'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    {diff > 0 ? `+${diff}` : diff === 0 ? '0.0' : diff}
                                  </td>
                                );
                              })}
                            </tr>
                            <tr className="bg-slate-50/60">
                              <td className="p-2 text-left pl-3 font-black text-slate-700 whitespace-nowrap">
                                本班各科年級排名
                              </td>
                              {cols.map((c) => {
                                const rk = myRanks[c.k];
                                if (!rk) {
                                  return (
                                    <td key={c.k} className="p-2 text-slate-300">
                                      -
                                    </td>
                                  );
                                }
                                return (
                                  <td key={c.k} className="p-2 whitespace-nowrap">
                                    <span
                                      className={`px-1.5 py-0.5 rounded font-black ${
                                        rk.rank === 1
                                          ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                          : 'text-slate-700'
                                      }`}
                                    >
                                      {rk.rank}/{rk.totalClasses}
                                    </span>
                                  </td>
                                );
                              })}
                            </tr>
                            <tr className="bg-amber-50/40">
                              <td className="p-2 text-left pl-3 font-black text-amber-900 whitespace-nowrap">
                                全年級高標（前{highStdRatio === 0.25 ? '25%' : '50%'}）
                              </td>
                              {cols.map((c) => (
                                <td key={c.k} className="p-2 text-amber-900">
                                  {gHigh[c.k] !== null && gHigh[c.k] !== undefined ? gHigh[c.k] : '-'}
                                </td>
                              ))}
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            <div className="flex flex-col lg:flex-row gap-6 items-start">
              {/* 左側成績總表 */}
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex-1 w-full">
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
                  <span className="font-black text-slate-800 text-lg">
                    {displayClassName} 全班成績明細 ({currentData.list.length} 人)
                  </span>
                  <span className="text-sm font-black text-slate-700 bg-white border border-slate-200 px-4 py-1.5 rounded-full shadow-sm">
                    五科班平均：{stats.avg.totalAvg} 分
                  </span>
                </div>
                <div className="overflow-x-auto w-full">
                  <table className="w-full text-center text-sm border-collapse">
                    <thead className="bg-white text-slate-500 font-black border-b-2 border-slate-200">
                      <tr>
                        <th
                          className="p-3 cursor-pointer hover:bg-slate-100 transition"
                          onClick={() => handleSort('number')}
                        >
                          座號 {sortConfig.key === 'number' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                        </th>
                        <th className="p-3 text-left">姓名</th>
                        <th className="p-3 text-blue-700">{includeCompInTotal ? '總分(含作文)' : '五科總分'}</th>
                        <th className="p-3">平均</th>
                        <th
                          className="p-3 text-slate-800 cursor-pointer hover:bg-slate-100 transition"
                          onClick={() => handleSort('rank')}
                        >
                          班排 {sortConfig.key === 'rank' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                        </th>
                        <th className="p-3">校排/PR</th>
                        {activeProvisionalRank && (
                          <th className="p-3 text-purple-700 bg-purple-50/50">暫定校排/PR</th>
                        )}
                        <th className="p-3 border-l border-slate-100">與對照相比</th>
                        <th className="p-3">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {currentData.list.map((s) => (
                        <tr key={s.studentNumber} className="hover:bg-slate-50 transition-colors font-bold text-slate-600">
                          <td className="p-3">{s.studentNumber}</td>
                          <td className="p-3 text-left text-slate-900">{s.studentName}</td>
                          <td className="p-3 font-black text-blue-600 text-lg bg-blue-50/30">
                            {s.hasData ? s.total : '-'}
                          </td>
                          <td
                            className={`p-3 ${
                              s.hasData && s.avg < 60 ? 'text-rose-600 bg-rose-50/70 font-black' : ''
                            }`}
                          >
                            {s.hasData ? (
                              <span>
                                {s.avg}
                                {s.avg < 60 && <span className="ml-0.5 text-[11px]">△</span>}
                              </span>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="p-3 font-black text-slate-900 bg-slate-50/50">{s.hasData ? s.rank : '-'}</td>
                          <td className="p-3 text-slate-500">
                            {v(s.raw.school_rank)} / {v(s.pr)}
                          </td>
                          {activeProvisionalRank && (
                            <td className="p-3 bg-purple-50/40 whitespace-nowrap">
                              {activeProvisionalRank.myClassMap[s.studentNumber] ? (
                                <span className="font-black text-purple-700">
                                  {activeProvisionalRank.myClassMap[s.studentNumber].schoolRank}
                                  <span className="text-slate-400 font-bold mx-1">/</span>
                                  <span className="text-purple-600">
                                    {activeProvisionalRank.myClassMap[s.studentNumber].pr}
                                  </span>
                                </span>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                          )}
                          <td className="p-2 border-l border-slate-100">
                            {s.hasData && s.prevTotal !== null ? (
                              <div className="flex flex-col items-center justify-center leading-tight">
                                <div>
                                  {s.progress > 0 ? (
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-emerald-700 font-black bg-emerald-50 border border-emerald-100">
                                      班排 +{s.progress}
                                    </span>
                                  ) : s.progress < 0 ? (
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-rose-700 font-black bg-rose-50 border border-rose-100">
                                      班排 {s.progress}
                                    </span>
                                  ) : (
                                    <span className="text-slate-500 font-bold">-</span>
                                  )}
                                </div>
                                <div
                                  className={`text-[10px] mt-1 font-black ${
                                    s.scoreDiff > 0
                                      ? 'text-emerald-500'
                                      : s.scoreDiff < 0
                                      ? 'text-rose-500'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {s.scoreDiff > 0
                                    ? `總分 +${s.scoreDiff}`
                                    : s.scoreDiff < 0
                                    ? `總分 ${s.scoreDiff}`
                                    : '總分持平'}
                                </div>
                                {s.prDiff !== null && (
                                  <div
                                    className={`text-[10px] mt-0.5 font-black ${
                                      s.prDiff > 0
                                        ? 'text-blue-600'
                                        : s.prDiff < 0
                                        ? 'text-amber-600'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    {s.prDiff > 0
                                      ? `PR +${s.prDiff}`
                                      : s.prDiff < 0
                                      ? `PR ${s.prDiff}`
                                      : 'PR 持平'}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                          <td className="p-3">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => {
                                  setHistoryStudentNum(String(s.studentNumber));
                                  setActiveTab('historyAnalysis');
                                }}
                                className="text-blue-700 font-black text-xs border border-blue-200 bg-blue-50 px-2.5 py-1.5 rounded-lg hover:bg-blue-600 hover:text-white transition shadow-sm"
                              >
                                歷次追蹤
                              </button>
                              <button
                                onClick={() => {
                                  setSelectedStudent(String(s.studentNumber));
                                  setActiveTab('scorePrint');
                                }}
                                className="text-slate-600 font-black text-xs border border-slate-300 bg-white px-2.5 py-1.5 rounded-lg hover:bg-slate-800 hover:text-white transition shadow-sm"
                              >
                                列印單張
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {currentData.list.length === 0 && (
                        <tr>
                          <td colSpan={activeProvisionalRank ? 9 : 8} className="p-8 text-slate-400 font-bold">
                            目前尚無學生名單，請先至上方「名單管理」匯入學生。
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 右側進退步排行榜 */}
              <div className="w-full lg:w-72 flex flex-col gap-4 shrink-0">
                <div className="bg-blue-50 rounded-2xl p-4 border border-blue-200 shadow-sm">
                  <h4 className="font-black text-blue-800 mb-3 flex items-center">
                    <span className="text-lg mr-2">🏆</span> PR值進步最多 (前五名)
                  </h4>
                  {progressRankings.topPrImprovers.length > 0 ? (
                    <div className="space-y-2">
                      {progressRankings.topPrImprovers.map((p, idx) => (
                        <div
                          key={idx}
                          className="flex justify-between items-center bg-white p-2 rounded-lg border border-blue-100"
                        >
                          <div className="flex flex-col leading-tight">
                            <span className="font-bold text-slate-700 text-sm">
                              {p.number} {p.name}
                            </span>
                            <span className="text-[10px] font-bold text-slate-400">
                              PR {p.prevPr} → {p.currPr}
                            </span>
                          </div>
                          <span className="font-black text-blue-600 text-sm">+{p.prDiff}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs font-bold text-blue-600/70">無 PR 比較資料或無人進步</span>
                  )}
                </div>

                <div className="bg-emerald-50 rounded-2xl p-4 border border-emerald-200 shadow-sm">
                  <h4 className="font-black text-emerald-800 mb-3 flex items-center">
                    <span className="text-lg mr-2">🚀</span> 總分進步最多 (前五名)
                  </h4>
                  {progressRankings.topImprovers.length > 0 ? (
                    <div className="space-y-2">
                      {progressRankings.topImprovers.map((p, idx) => (
                        <div
                          key={idx}
                          className="flex justify-between items-center bg-white p-2 rounded-lg border border-emerald-100"
                        >
                          <span className="font-bold text-slate-700 text-sm">
                            {p.number} {p.name}
                          </span>
                          <span className="font-black text-emerald-600 text-sm">+{p.diff} 分</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs font-bold text-emerald-600/70">無比較資料或無人進步</span>
                  )}
                </div>

                <div className="bg-rose-50 rounded-2xl p-4 border border-rose-200 shadow-sm">
                  <h4 className="font-black text-rose-800 mb-3 flex items-center">
                    <span className="text-lg mr-2">📉</span> 總分退步最多 (前五名)
                  </h4>
                  {progressRankings.topRegressors.length > 0 ? (
                    <div className="space-y-2">
                      {progressRankings.topRegressors.map((p, idx) => (
                        <div
                          key={idx}
                          className="flex justify-between items-center bg-white p-2 rounded-lg border border-rose-100"
                        >
                          <span className="font-bold text-slate-700 text-sm">
                            {p.number} {p.name}
                          </span>
                          <span className="font-black text-rose-600 text-sm">{p.diff} 分</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs font-bold text-rose-600/70">無比較資料或無人退步</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= 輸入成績 ================= */}
        {activeTab === 'scoreInput' && (
          <div className="w-full pb-10 max-w-7xl mx-auto">
            <div className="flex flex-wrap justify-between items-center gap-3 mb-6 bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
              <h2 className="text-xl font-black text-slate-800 flex flex-wrap items-center gap-2">
                <span>快速輸入成績</span>
                <span className="text-sm text-blue-800 font-black bg-blue-50 px-3.5 py-1 rounded-full border border-blue-200">
                  {currentSemesterObj?.name} {displayClassName}
                </span>
                <span className="text-sm text-slate-600 font-bold bg-slate-100 px-3.5 py-1 rounded-full border border-slate-200">
                  {cExam?.name}
                </span>
              </h2>
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex items-center gap-2 bg-indigo-50/70 border-2 border-indigo-200 px-3 py-2 rounded-xl cursor-pointer hover:bg-indigo-100/70 transition select-none">
                  <input
                    type="checkbox"
                    checked={showSubjectSubtotals}
                    onChange={(e) => setShowSubjectSubtotals(e.target.checked)}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  <span className="text-xs font-black text-indigo-900">自動加總國/英總分</span>
                </label>
                <select
                  className="border-2 border-slate-200 rounded-xl p-2 text-sm font-black text-blue-800 bg-blue-50 outline-none"
                  value={safeCurrentExamId}
                  onChange={(e) => setCurrentExamId(e.target.value)}
                >
                  {exams.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden w-full overflow-x-auto">
              <table className="w-full text-center border-collapse min-w-[880px]">
                <thead className="bg-slate-100 text-slate-600">
                  <tr>
                    <th className="p-4 sticky left-0 bg-slate-200 font-black text-sm border-r border-slate-300 text-slate-800">
                      座號/姓名
                    </th>
                    {inputCols.map((c) => (
                      <React.Fragment key={c.k}>
                        <th className="p-4 font-black border-r border-slate-200 text-sm whitespace-nowrap">
                          {c.l}
                        </th>
                        {showSubjectSubtotals && c.k === 'chi_written' && (
                          <th className="p-4 font-black border-r border-indigo-200 bg-indigo-100/80 text-indigo-900 text-sm whitespace-nowrap">
                            國文總分
                          </th>
                        )}
                        {showSubjectSubtotals && c.k === 'eng_written' && (
                          <th className="p-4 font-black border-r border-indigo-200 bg-indigo-100/80 text-indigo-900 text-sm whitespace-nowrap">
                            英文總分
                          </th>
                        )}
                      </React.Fragment>
                    ))}
                    <th className="p-4 bg-slate-800 text-white font-black text-sm whitespace-nowrap">
                      {includeCompInTotal ? '總分(含作文)' : '五科總分'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...currentData.list]
                    .sort((a, b) => a.studentNumber - b.studentNumber)
                    .map((s, rIdx) => {
                      const hasChiInput =
                        (s.raw.chi_choice !== '' && s.raw.chi_choice !== undefined && s.raw.chi_choice !== null) ||
                        (s.raw.chi_written !== '' && s.raw.chi_written !== undefined && s.raw.chi_written !== null);
                      const hasEngInput =
                        (s.raw.eng_choice !== '' && s.raw.eng_choice !== undefined && s.raw.eng_choice !== null) ||
                        (s.raw.eng_written !== '' && s.raw.eng_written !== undefined && s.raw.eng_written !== null);

                      return (
                        <tr
                          key={s.studentNumber}
                          className="hover:bg-blue-50/40 focus-within:bg-blue-50/40 transition-colors"
                        >
                          <td className="p-3 font-black sticky left-0 bg-white border-r border-slate-200 text-slate-700 text-sm whitespace-nowrap shadow-[2px_0_5px_rgba(0,0,0,0.02)]">
                            {s.studentNumber} {s.studentName}
                          </td>
                          {inputCols.map((c) => {
                            const rawVal = s.raw[c.k];
                            const hasVal = rawVal !== '' && rawVal !== undefined && rawVal !== null;
                            const isWrittenHigh =
                              (c.k === 'chi_written' || c.k === 'eng_written') && hasVal && Number(rawVal) >= 25;
                            const isSubjectFail =
                              ['math', 'sci', 'soc'].includes(c.k) && hasVal && Number(rawVal) < 60;

                            return (
                              <React.Fragment key={c.k}>
                                <td className="p-1 border-r border-slate-100">
                                  <input
                                    type="number"
                                    data-row={rIdx}
                                    data-col={c.k}
                                    disabled={Boolean(currentCohort?.locked)}
                                    onWheel={(e) => e.currentTarget.blur()}
                                    onKeyDown={(e) => handleKeyDown(e, rIdx, c.k)}
                                    onPaste={(e) => handlePaste(e, rIdx, c.k)}
                                    className={`w-full h-12 text-center border-none focus:ring-2 focus:ring-inset focus:ring-blue-500 outline-none rounded-lg transition disabled:opacity-70 disabled:cursor-not-allowed ${
                                      isWrittenHigh
                                        ? 'bg-amber-100/90 text-amber-900 font-black ring-1 ring-inset ring-amber-300'
                                        : isSubjectFail
                                        ? 'bg-rose-50 text-rose-600 font-black ring-1 ring-inset ring-rose-200'
                                        : 'bg-transparent font-bold text-slate-800'
                                    }`}
                                    value={rawVal ?? ''}
                                    onChange={(e) => handleScoreChange(s.studentNumber, c.k, e.target.value)}
                                    placeholder="-"
                                  />
                                </td>
                                {showSubjectSubtotals && c.k === 'chi_written' && (
                                  <td
                                    className={`p-2 border-r border-indigo-100 font-black text-base select-none ${
                                      hasChiInput && s.chi < 60
                                        ? 'bg-rose-100/70 text-rose-700'
                                        : 'bg-indigo-50/60 text-indigo-800'
                                    }`}
                                    title="國選 + 國手 自動加總"
                                  >
                                    {hasChiInput ? s.chi : '-'}
                                  </td>
                                )}
                                {showSubjectSubtotals && c.k === 'eng_written' && (
                                  <td
                                    className={`p-2 border-r border-indigo-100 font-black text-base select-none ${
                                      hasEngInput && s.eng < 60
                                        ? 'bg-rose-100/70 text-rose-700'
                                        : 'bg-indigo-50/60 text-indigo-800'
                                    }`}
                                    title="英選 + 英手 自動加總"
                                  >
                                    {hasEngInput ? s.eng : '-'}
                                  </td>
                                )}
                              </React.Fragment>
                            );
                          })}
                          <td className="p-3 bg-slate-50 font-black text-slate-800 text-lg">
                            {s.hasData ? s.total : '-'}
                          </td>
                        </tr>
                      );
                    })}
                  {currentData.list.length === 0 && (
                    <tr>
                      <td
                        colSpan={inputCols.length + (showSubjectSubtotals ? 4 : 2)}
                        className="p-8 text-slate-400 font-bold"
                      >
                        目前尚無學生名單，請先至上方「名單管理」匯入學生。
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-500 font-bold bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm">
              <span className="inline-flex items-center">
                <span className="text-base mr-1.5">💡</span>
                支援從 Excel 直接複製貼上整塊成績！按下「Enter」或「↓」自動跳至下一位同學。
              </span>
              <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-900 px-2.5 py-0.5 rounded-full border border-amber-300">
                手寫 25 分以上醒目標示（滿分 30 分）
              </span>
              <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-600 px-2.5 py-0.5 rounded-full border border-rose-200">
                數學/自然/社會不及格紅字標示
              </span>
            </div>
          </div>
        )}

        {/* ================= 歷次班排與校排進步追蹤 ================= */}
        {activeTab === 'historyAnalysis' && (
          <div className="w-full pb-16 print:pb-0 max-w-7xl print:max-w-none mx-auto space-y-6 print:space-y-0">
            {/* 上方控制列 */}
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 flex flex-wrap justify-between items-center gap-4 no-print">
              <div>
                <h2 className="text-xl font-black text-slate-800 flex items-center gap-2">
                  <span>📈 學生歷屆班排與校排進步追蹤</span>
                  <span className="text-xs font-black bg-blue-50 text-blue-700 border border-blue-200 px-3 py-1 rounded-full">
                    {getCohortRangeLabel(currentCohort)}
                  </span>
                </h2>
                <p className="text-xs font-bold text-slate-500 mt-1">
                  自動彙整該生於國中三年（7–9 年級）所有已建檔段考的班排、校排與 PR 變化，列印時自動強制單頁 A4 橫式輸出。
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={historyStudentNum === 'ALL' || !activeHistoryStudent || sortedStudentsForSelect.length <= 1}
                  onClick={() => {
                    const idx = sortedStudentsForSelect.findIndex(
                      (s) => s.number === activeHistoryStudent.number
                    );
                    const prevIdx = (idx - 1 + sortedStudentsForSelect.length) % sortedStudentsForSelect.length;
                    setHistoryStudentNum(String(sortedStudentsForSelect[prevIdx].number));
                  }}
                  className="px-3 py-2 rounded-xl border-2 border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-black text-slate-700 disabled:opacity-40 transition"
                >
                  ◀ 上一位
                </button>
                <select
                  value={
                    historyStudentNum === 'ALL'
                      ? 'ALL'
                      : activeHistoryStudent
                      ? String(activeHistoryStudent.number)
                      : ''
                  }
                  onChange={(e) => setHistoryStudentNum(e.target.value)}
                  className="p-2.5 rounded-xl border-2 border-blue-200 font-black text-slate-800 outline-none bg-blue-50/60"
                >
                  {sortedStudentsForSelect.length > 0 && (
                    <option value="ALL">🌟 全班連續列印 (一鍵列印)</option>
                  )}
                  {sortedStudentsForSelect.map((s) => (
                    <option key={s.id} value={String(s.number)}>
                      {s.number}號 {s.name}
                    </option>
                  ))}
                  {sortedStudentsForSelect.length === 0 && <option value="">尚無學生名單</option>}
                </select>
                <button
                  type="button"
                  disabled={historyStudentNum === 'ALL' || !activeHistoryStudent || sortedStudentsForSelect.length <= 1}
                  onClick={() => {
                    const idx = sortedStudentsForSelect.findIndex(
                      (s) => s.number === activeHistoryStudent.number
                    );
                    const nextIdx = (idx + 1) % sortedStudentsForSelect.length;
                    setHistoryStudentNum(String(sortedStudentsForSelect[nextIdx].number));
                  }}
                  className="px-3 py-2 rounded-xl border-2 border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-black text-slate-700 disabled:opacity-40 transition"
                >
                  下一位 ▶
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="bg-slate-800 hover:bg-slate-900 text-white px-5 py-2.5 rounded-xl text-sm font-black shadow-sm transition"
                >
                  {historyStudentNum === 'ALL' ? `一鍵列印全班 (${sortedStudentsForSelect.length} 頁)` : '列印追蹤表'}
                </button>
              </div>
            </div>

            {sortedStudentsForSelect.length === 0 ? (
              <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center text-slate-400 font-bold">
                目前尚無學生名單，請先至「名單管理」匯入學生。
              </div>
            ) : (
              <div>
                {historyRenderList.map((item) => (
                  <StudentHistoryReportPage
                    key={item.stu.number}
                    stu={item.stu}
                    records={item.records}
                    summary={item.summary}
                    currentCohort={currentCohort}
                    teacherName={teacherName}
                    printDate={printDate}
                    isBatchMode={historyStudentNum === 'ALL'}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= 單張/全班成績單列印 ================= */}
        {activeTab === 'scorePrint' && (
          <div className="w-full flex flex-col items-center pb-20">
            <div className="w-full max-w-[1050px] no-print bg-white p-5 rounded-2xl border border-slate-200 mb-5 flex flex-wrap justify-between items-center gap-4 shadow-sm">
              <div>
                <h3 className="font-black text-slate-800 text-lg leading-tight">
                  列印預覽模式（{currentSemesterObj?.name} {displayClassName}）
                </h3>
                <p className="text-xs text-slate-500 font-bold mt-1">
                  此畫面採用固定 A4 橫式比例，列印結果與螢幕預覽完全一致。
                </p>
              </div>
              <div className="flex flex-wrap gap-3 items-center">
                <select
                  value={compareExamId}
                  onChange={(e) => setCompareExamId(e.target.value)}
                  title="選擇雷達圖與上次對照比較的段考"
                  className="p-2.5 rounded-xl border-2 border-slate-200 text-xs font-black text-slate-700 outline-none bg-slate-50"
                >
                  <option value="AUTO">
                    對照：自動前一次
                    {resolvedCompareExamId
                      ? `（${allCohortExamsFlat.find((e) => e.combinedId === resolvedCompareExamId)?.name || ''}）`
                      : '（無更早紀錄）'}
                  </option>
                  <option value="NONE">對照：不顯示上次</option>
                  {allCohortExamsFlat
                    .filter((e) => e.combinedId !== combinedCurrentExamId)
                    .map((e) => (
                      <option key={e.combinedId} value={e.combinedId}>
                        對照：{e.name}
                      </option>
                    ))}
                </select>
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                  <span className="text-xs font-black text-slate-500 px-2">高標</span>
                  {[
                    { label: '前50%', val: 0.5 },
                    { label: '前25%', val: 0.25 }
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => {
                        setHighStdRatio(opt.val);
                        try {
                          localStorage.setItem('rc_high_std_ratio', String(opt.val));
                        } catch (e) {}
                      }}
                      className={`text-xs font-black px-2.5 py-1 rounded-lg transition ${
                        highStdRatio === opt.val
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <select
                  value={selectedStudent}
                  onChange={(e) => setSelectedStudent(e.target.value)}
                  className="p-2.5 rounded-xl border-2 border-slate-200 font-black text-slate-700 outline-none bg-slate-50"
                >
                  <option value="ALL">🌟 全班連續列印 (一鍵列印)</option>
                  {[...currentStudents]
                    .sort((a, b) => a.number - b.number)
                    .map((s) => (
                      <option key={s.id} value={String(s.number)}>
                        {s.number}號 {s.name}
                      </option>
                    ))}
                </select>
                <button
                  onClick={() => window.print()}
                  className="bg-slate-800 text-white px-6 py-3 rounded-xl font-black shadow-md hover:bg-slate-900 transition flex items-center"
                >
                  <svg
                    className="w-5 h-5 mr-2"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
                    />
                  </svg>
                  執行列印
                </button>
              </div>
            </div>

            {/* 統一編輯區：全班成績單共用備註與排版控制 */}
            <div className="w-full max-w-[1050px] no-print bg-white p-5 rounded-2xl border-2 border-blue-200 mb-8 shadow-sm">
              <div className="flex flex-wrap justify-between items-center gap-3 mb-3">
                <div>
                  <h4 className="font-black text-slate-800 text-base flex items-center gap-2">
                    <span>📝 全班成績單統一備註區</span>
                    <span className="text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-0.5 rounded-full">
                      目前 {teacherNotes.split('\n').length} 行・即時套用至全班
                    </span>
                  </h4>
                  <p className="text-xs font-bold text-slate-500 mt-0.5">
                    在此統一編輯老師回饋與考後反思，下方全班每位同學的成績單都會同步更新並自動雲端存檔。
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {/* 列印日期快速調整 */}
                  <div className="flex items-center gap-1.5 bg-slate-100 px-2.5 py-1 rounded-xl border border-slate-200">
                    <span className="text-xs font-black text-slate-500">日期</span>
                    <input
                      type="text"
                      value={printDate}
                      onChange={(e) => saveUserSettings(cohorts, teacherName, false, { printDate: e.target.value })}
                      placeholder="2026.10.15."
                      className="text-xs font-black text-slate-800 bg-white border border-slate-200 focus:border-blue-500 rounded-lg px-2 py-1 outline-none w-28 text-center"
                    />
                  </div>

                  {/* 行距快速調整 */}
                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                    <span className="text-xs font-black text-slate-500 px-2">行距</span>
                    {[
                      { label: '極密', val: 1.25 },
                      { label: '適中', val: 1.4 },
                      { label: '寬鬆', val: 1.65 }
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => saveUserSettings(cohorts, teacherName, true, { noteLineHeight: opt.val })}
                        className={`text-xs font-black px-2.5 py-1 rounded-lg transition ${
                          noteLineHeight === opt.val
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'text-slate-600 hover:bg-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {/* 字體大小快速調整 */}
                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                    <span className="text-xs font-black text-slate-500 px-2">字級</span>
                    {[
                      { label: '小', val: 12 },
                      { label: '中', val: 13 },
                      { label: '大', val: 14.5 }
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => saveUserSettings(cohorts, teacherName, true, { noteFontSize: opt.val })}
                        className={`text-xs font-black px-2.5 py-1 rounded-lg transition ${
                          noteFontSize === opt.val
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'text-slate-600 hover:bg-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {cohorts.filter((c) => !c.archived).length > 1 && (
                    <button
                      type="button"
                      onClick={handleApplyNotesToAllCohorts}
                      className="text-xs font-black text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-xl transition"
                    >
                      套用至全部現役班級
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleSaveNoteTemplate}
                    className="text-xs font-black text-white bg-blue-600 hover:bg-blue-700 px-3 py-1.5 rounded-xl shadow-sm transition"
                  >
                    💾 留存為常用範本
                  </button>
                </div>
              </div>

              {/* 常用備註範本庫（留存與一鍵沿用） */}
              <div className="mb-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div className="text-xs font-black text-slate-600 mb-2 flex items-center justify-between">
                  <span>📚 常用備註範本庫（點擊即可直接沿用，共 {savedNoteTemplates.length} 筆）</span>
                </div>
                {savedNoteTemplates.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {savedNoteTemplates.map((tpl) => (
                      <div
                        key={tpl.id}
                        className="inline-flex items-center bg-white border border-slate-200 hover:border-blue-400 rounded-lg shadow-sm overflow-hidden transition"
                      >
                        <button
                          type="button"
                          onClick={() => handleApplyNoteTemplate(tpl)}
                          title={`最後儲存：${tpl.updatedAt}`}
                          className="px-3 py-1.5 text-xs font-black text-slate-700 hover:text-blue-700 hover:bg-blue-50/60 transition"
                        >
                          📄 {tpl.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteNoteTemplate(tpl)}
                          className="px-2 py-1.5 text-xs font-black text-slate-400 hover:text-rose-600 hover:bg-rose-50 border-l border-slate-100 transition"
                          title="刪除此範本"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs font-bold text-slate-400">
                    尚未留存範本，編輯好下方內容後可點擊右上角「💾 留存為常用範本」，下次段考即可一鍵沿用！
                  </div>
                )}
              </div>

              <textarea
                value={teacherNotes}
                onChange={handleNotesChange}
                rows={7}
                placeholder="請在此統一輸入要給全班學生的備註、提醒或考後反思題目..."
                className="w-full border-2 border-slate-200 focus:border-blue-500 rounded-xl p-3.5 text-sm font-bold text-slate-800 bg-slate-50 focus:bg-white outline-none leading-relaxed resize-y transition"
              />
            </div>

            <div className="printable-report-area w-full flex flex-col items-center">
              {selectedStudent === 'ALL' ? (
                currentStudents.length > 0 ? (
                  [...currentStudents]
                    .sort((a, b) => a.number - b.number)
                    .map((stu) => (
                      <ReportCardView
                        key={stu.number}
                        stu={stu}
                        currentData={currentData}
                        previousData={previousData}
                        stats={stats}
                        currentSemesterObj={currentSemesterObj}
                        displayClassName={displayClassName}
                        cExam={cExam}
                        teacherNotes={teacherNotes}
                        teacherName={teacherName}
                        printDate={printDate}
                        noteFontSize={noteFontSize}
                        noteLineHeight={noteLineHeight}
                      />
                    ))
                ) : (
                  <ReportCardView stu={null} />
                )
              ) : (
                <ReportCardView
                  stu={currentStudents.find((s) => s.number === Number(selectedStudent)) || currentStudents[0] || null}
                  currentData={currentData}
                  previousData={previousData}
                  stats={stats}
                  currentSemesterObj={currentSemesterObj}
                  displayClassName={displayClassName}
                  cExam={cExam}
                  teacherNotes={teacherNotes}
                  teacherName={teacherName}
                  printDate={printDate}
                  noteFontSize={noteFontSize}
                  noteLineHeight={noteLineHeight}
                />
              )}
            </div>
          </div>
        )}

        {/* ================= 系統設定（屆別班級、封存歸檔、段考設定） ================= */}
        {activeTab === 'settings' && (
          <div className="w-full pb-10 max-w-4xl mx-auto space-y-6">
            <div className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-slate-200">
              <h3 className="text-2xl font-black mb-6 text-slate-800 flex items-center">
                <span className="mr-3">⚙️</span> 系統與班級屆別設定
              </h3>

              {/* 導師署名 */}
              <div className="mb-8 bg-slate-50 p-6 rounded-2xl border border-slate-200">
                <h4 className="font-black text-lg text-slate-700 mb-3 border-b-2 border-slate-200 pb-2">
                  導師署名設定
                </h4>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    value={teacherName}
                    onChange={(e) => saveUserSettings(cohorts, e.target.value, false)}
                    className="border-2 border-slate-200 bg-white rounded-xl px-4 py-2 font-black text-slate-800 outline-none focus:border-blue-500 w-48"
                    placeholder="輸入導師姓名"
                  />
                  <span className="text-sm font-bold text-slate-500">
                    預覽：導師 {teacherName} {printDate}（顯示於成績單右下角）
                  </span>
                </div>
              </div>

              {/* 帳號與密碼管理（後台設定） */}
              <div className="mb-8 bg-slate-50 p-6 rounded-2xl border border-slate-200 space-y-6">
                <div>
                  <h4 className="font-black text-lg text-slate-700 mb-1">🔐 帳號密碼設定</h4>
                  <p className="text-xs font-bold text-slate-500 border-b-2 border-slate-200 pb-3">
                    目前登入帳號：<strong>{loggedInUser.username}</strong>（
                    {isAdminView
                      ? '系統管理員'
                      : loggedInUser.role === 'admin'
                      ? '一般導師｜管理員視角預覽中'
                      : '一般導師'}
                    ）
                  </p>
                </div>

                {accountMsg && (
                  <div className="bg-blue-50 border border-blue-200 text-blue-800 text-xs font-black px-4 py-2.5 rounded-xl">
                    {accountMsg}
                  </div>
                )}

                {/* 修改自己密碼 */}
                <form onSubmit={handleChangeOwnPassword} className="bg-white p-4 rounded-xl border border-slate-200">
                  <div className="text-sm font-black text-slate-700 mb-3">修改我的登入密碼</div>
                  <div className="flex flex-wrap gap-3 items-center">
                    <input
                      type="password"
                      value={ownPasswordForm.current}
                      onChange={(e) => setOwnPasswordForm({ ...ownPasswordForm, current: e.target.value })}
                      placeholder="輸入目前密碼"
                      className="border-2 border-slate-200 rounded-xl px-3 py-2 text-sm font-bold bg-slate-50 focus:bg-white focus:border-blue-500 outline-none w-44"
                      required
                    />
                    <input
                      type="password"
                      value={ownPasswordForm.next}
                      onChange={(e) => setOwnPasswordForm({ ...ownPasswordForm, next: e.target.value })}
                      placeholder="輸入新密碼（至少4碼）"
                      className="border-2 border-slate-200 rounded-xl px-3 py-2 text-sm font-bold bg-slate-50 focus:bg-white focus:border-blue-500 outline-none w-48"
                      required
                    />
                    <button
                      type="submit"
                      className="bg-slate-800 hover:bg-slate-900 text-white text-xs font-black px-4 py-2.5 rounded-xl transition"
                    >
                      更新密碼
                    </button>
                  </div>
                </form>

                {/* 管理員專屬：新增與管理其他老師帳號 */}
                {isAdminView && (
                  <div className="bg-white p-4 rounded-xl border-2 border-blue-100 space-y-4">
                    <div>
                      <div className="text-sm font-black text-blue-900">👥 老師帳號管理（管理員後台）</div>
                      <p className="text-xs font-bold text-slate-500 mt-0.5">
                        可直接在此幫其他老師開立帳號與密碼，每位老師的班級與成績完全隔離。
                      </p>
                    </div>

                    <form onSubmit={handleCreateAccount} className="flex flex-wrap gap-2.5 items-center">
                      <input
                        type="text"
                        value={newAccountForm.username}
                        onChange={(e) => setNewAccountForm({ ...newAccountForm, username: e.target.value })}
                        placeholder="新帳號（英數，如 lin705）"
                        className="border-2 border-slate-200 rounded-xl px-3 py-2 text-sm font-bold bg-slate-50 focus:bg-white focus:border-blue-500 outline-none w-48"
                        required
                      />
                      <input
                        type="text"
                        value={newAccountForm.password}
                        onChange={(e) => setNewAccountForm({ ...newAccountForm, password: e.target.value })}
                        placeholder="設定密碼"
                        className="border-2 border-slate-200 rounded-xl px-3 py-2 text-sm font-bold bg-slate-50 focus:bg-white focus:border-blue-500 outline-none w-36"
                        required
                      />
                      <input
                        type="text"
                        value={newAccountForm.name}
                        onChange={(e) => setNewAccountForm({ ...newAccountForm, name: e.target.value })}
                        placeholder="老師姓名（如 林美美）"
                        className="border-2 border-slate-200 rounded-xl px-3 py-2 text-sm font-bold bg-slate-50 focus:bg-white focus:border-blue-500 outline-none w-40"
                        required
                      />
                      <button
                        type="submit"
                        className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-black px-4 py-2.5 rounded-xl shadow-sm transition"
                      >
                        ＋ 新增帳號
                      </button>
                    </form>

                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                      {accounts.map((acc) => (
                        <div key={acc.username} className="flex flex-wrap justify-between items-center p-3 bg-slate-50/50 gap-2">
                          <div className="flex items-center gap-2 text-sm">
                            <span className="font-black text-slate-800">{acc.name}</span>
                            <span className="text-xs font-bold text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                              帳號：{acc.username}
                            </span>
                            {acc.role === 'admin' && (
                              <span className="text-[10px] font-black bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                                管理員
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleResetAccountPassword(acc)}
                              className="text-xs font-black text-blue-600 bg-blue-50 hover:bg-blue-100 px-3 py-1 rounded-lg transition"
                            >
                              重設密碼
                            </button>
                            {acc.username !== 'admin' && (
                              <button
                                type="button"
                                onClick={() => handleDeleteAccount(acc)}
                                className="text-xs font-black text-rose-600 bg-rose-50 hover:bg-rose-100 px-3 py-1 rounded-lg transition"
                              >
                                刪除
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 國中屆別班級管理（含畢業封存功能） */}
              <div className="mb-8 bg-slate-50 p-6 rounded-2xl border border-slate-200">
                <div className="flex flex-wrap justify-between items-center border-b-2 border-slate-200 pb-3 mb-4 gap-2">
                  <div>
                    <h4 className="font-black text-lg text-slate-700">班級屆別管理（國中 7–9 年級）</h4>
                    <p className="text-xs font-bold text-slate-500 mt-0.5">
                      依入學學年度自動推算 7→8→9 年級班名，三年成績自動貫通。
                    </p>
                  </div>
                  <button
                    onClick={() => setNewCohortModal({ isOpen: true, entryYear: '114', classOrder: '' })}
                    className="text-sm bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl font-black shadow-sm transition"
                  >
                    ＋ 新增屆別班級
                  </button>
                </div>

                {/* 現役班級 */}
                <div className="mb-5">
                  <span className="text-xs font-black text-slate-500 block mb-2">現役班級</span>
                  <div className="space-y-2.5">
                    {cohorts.filter((c) => !c.archived).map((c) => (
                      <div
                        key={c.id}
                        className={`bg-white border-2 p-4 rounded-xl flex flex-wrap justify-between items-center gap-3 transition ${
                          c.id === activeCohortId ? 'border-blue-500 shadow-sm' : 'border-slate-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-black text-slate-800 text-base">{getCohortRangeLabel(c)}</span>
                          {c.id === activeCohortId && (
                            <span className="text-[11px] font-black bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                              目前檢視
                            </span>
                          )}
                          {c.locked && (
                            <span className="text-[11px] font-black bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                              🔒 已鎖定
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {c.id !== activeCohortId && (
                            <button
                              onClick={() => setCurrentCohortId(c.id)}
                              className="text-xs font-black text-blue-600 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition"
                            >
                              切換檢視
                            </button>
                          )}
                          <button
                            onClick={() => handleToggleLockCohort(c)}
                            className={`text-xs font-black px-3 py-1.5 rounded-lg border transition ${
                              c.locked
                                ? 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                                : 'text-slate-700 bg-slate-100 border-slate-200 hover:bg-slate-200'
                            }`}
                          >
                            {c.locked ? '🔓 解除鎖定' : '🔒 鎖定防誤改'}
                          </button>
                          <button
                            onClick={() => handleToggleArchiveCohort(c)}
                            className="text-xs font-black text-amber-700 bg-amber-50 border border-amber-200 hover:bg-amber-100 px-3 py-1.5 rounded-lg transition"
                          >
                            📦 畢業封存
                          </button>
                          <button
                            onClick={() => handleDeleteCohort(c)}
                            className="text-xs font-black text-rose-600 bg-rose-50 border border-rose-200 hover:bg-rose-100 px-3 py-1.5 rounded-lg transition"
                          >
                            刪除
                          </button>
                        </div>
                      </div>
                    ))}
                    {cohorts.filter((c) => !c.archived).length === 0 && (
                      <div className="text-sm font-bold text-slate-400 py-3">目前沒有現役班級。</div>
                    )}
                  </div>
                </div>

                {/* 已畢業封存班級 */}
                {archivedCount > 0 && (
                  <div className="pt-4 border-t border-slate-200">
                    <span className="text-xs font-black text-amber-700 block mb-2">
                      📦 已畢業／封存班級（{archivedCount} 班）
                    </span>
                    <div className="space-y-2.5">
                      {cohorts.filter((c) => c.archived).map((c) => (
                        <div
                          key={c.id}
                          className="bg-slate-100 border-2 border-slate-200 p-4 rounded-xl flex flex-wrap justify-between items-center gap-3"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-black text-slate-600 text-base">{getCohortRangeLabel(c)}</span>
                            <span className="text-[11px] font-bold bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full">
                              已封存
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => {
                                setShowArchived(true);
                                setCurrentCohortId(c.id);
                                setActiveTab('scoreDashboard');
                              }}
                              className="text-xs font-black text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 px-3 py-1.5 rounded-lg transition"
                            >
                              查閱成績
                            </button>
                            <button
                              onClick={() => handleToggleArchiveCohort(c)}
                              className="text-xs font-black text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 px-3 py-1.5 rounded-lg transition"
                            >
                              取消封存
                            </button>
                            <button
                              onClick={() => handleDeleteCohort(c)}
                              className="text-xs font-black text-rose-600 bg-rose-50 border border-rose-200 hover:bg-rose-100 px-3 py-1.5 rounded-lg transition"
                            >
                              刪除
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 目前選定屆別的 6 個學期與段考微調 */}
              {currentCohort && (
                <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200">
                  <h4 className="font-black text-lg text-slate-700 mb-1">
                    段考項目設定（{getCohortRangeLabel(currentCohort)}）
                  </h4>
                  <p className="text-xs font-bold text-slate-500 mb-4 border-b-2 border-slate-200 pb-3">
                    可針對這屆的每一個學期新增、修改或刪除段考名稱（例如新增模擬考）。
                  </p>
                  <div className="space-y-4">
                    {cohortSemesters.map((sem) => (
                      <div key={sem.id} className="bg-white border-2 border-slate-200 p-4 rounded-2xl shadow-sm">
                        <div className="font-black text-slate-800 text-base mb-3 flex items-center gap-2">
                          <span>{sem.name}</span>
                          <span className="text-xs bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-0.5 rounded-full">
                            {getDynamicClassName(currentCohort, sem.year)}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2.5">
                          {(sem.exams || []).map((ex) => (
                            <div
                              key={ex.id}
                              className="bg-blue-50 border-2 border-blue-100 px-3 py-1.5 rounded-xl flex items-center"
                            >
                              <input
                                value={ex.name}
                                onChange={(e) => handleEditExamName(sem.id, ex.id, e.target.value)}
                                className="font-black text-sm bg-transparent outline-none w-28 text-blue-900"
                              />
                              <button
                                onClick={() => handleRemoveExam(sem.id, ex.id)}
                                className="ml-2 text-blue-300 hover:text-rose-500 font-black"
                              >
                                ✕
                              </button>
                            </div>
                          ))}
                          <button
                            onClick={() => handleAddExamToSemester(sem.id)}
                            className="text-xs font-black text-blue-600 bg-white border-2 border-blue-200 hover:bg-blue-100 px-4 py-1.5 rounded-xl transition"
                          >
                            ＋ 新增考試
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= 名單管理 ================= */}
        {activeTab === 'studentManagement' && (
          <div className="w-full pb-10 max-w-5xl mx-auto space-y-6">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
              <h3 className="text-xl font-black mb-1 text-slate-800 flex flex-wrap items-center gap-2">
                <span>🧑‍🤝‍🧑 {displayClassName} 名單管理</span>
                <span className="text-sm font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
                  共 {currentStudents.length} 人
                </span>
              </h3>
              <p className="text-xs font-bold text-slate-500 mb-5">
                此名單將自動套用於「{getCohortRangeLabel(currentCohort)}」國中三年的所有學期。
              </p>

              {/* 單獨新增人員 */}
              <form
                onSubmit={handleAddSingleStudent}
                className="mb-6 bg-blue-50/60 border-2 border-blue-200 p-4 rounded-xl"
              >
                <h4 className="font-black text-blue-900 text-sm mb-1">➕ 單獨新增學生（補登名單／轉學生）</h4>
                <p className="text-xs text-slate-500 mb-3 font-bold">
                  直接輸入座號與姓名即可加入現有名單，不會影響其他同學原本已建檔的成績。
                </p>
                {studentFormError && (
                  <div className="mb-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-3 py-2 rounded-lg">
                    ⚠️ {studentFormError}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="number"
                    min="1"
                    value={singleStudentForm.number}
                    onChange={(e) => {
                      const val = e.target.value;
                      const parsed = parseInt(val, 10);
                      setSingleStudentForm((prev) => ({
                        ...prev,
                        number: val,
                        gender: !isNaN(parsed) ? (parsed <= 20 ? 'F' : 'M') : prev.gender
                      }));
                      if (studentFormError) setStudentFormError('');
                    }}
                    placeholder="座號（如 15）"
                    className="w-32 border-2 border-slate-200 bg-white rounded-xl px-3 py-2 text-sm font-bold text-slate-800 outline-none focus:border-blue-500"
                    required
                  />
                  <input
                    type="text"
                    value={singleStudentForm.name}
                    onChange={(e) => {
                      setSingleStudentForm((prev) => ({ ...prev, name: e.target.value }));
                      if (studentFormError) setStudentFormError('');
                    }}
                    placeholder="學生姓名（如 陳小華）"
                    className="flex-1 min-w-[160px] border-2 border-slate-200 bg-white rounded-xl px-3 py-2 text-sm font-bold text-slate-800 outline-none focus:border-blue-500"
                    required
                  />
                  <select
                    value={singleStudentForm.gender}
                    onChange={(e) => setSingleStudentForm((prev) => ({ ...prev, gender: e.target.value }))}
                    className="border-2 border-slate-200 bg-white rounded-xl px-3 py-2 text-sm font-bold text-slate-800 outline-none focus:border-blue-500"
                  >
                    <option value="M">男</option>
                    <option value="F">女</option>
                  </select>
                  <button
                    type="submit"
                    className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-xl font-black text-sm shadow-sm transition"
                  >
                    ＋ 加入名單
                  </button>
                </div>
              </form>

              <div className="mb-6 bg-slate-50 border border-slate-200 p-4 rounded-xl">
                <h4 className="font-black text-slate-800 text-sm mb-2">快速批次匯入</h4>
                <p className="text-xs text-slate-500 mb-3 font-bold">
                  請從 Excel 複製座號與姓名（例如：1 王小明），貼入下方文字框後點擊匯入，這將覆蓋目前屆別的名單。
                </p>
                <textarea
                  className="w-full h-32 border-2 border-slate-200 p-3 rounded-lg text-sm outline-none focus:border-blue-500 font-bold bg-white mb-2"
                  placeholder={'1 王小明\n2 李大華'}
                  value={batchImportText}
                  onChange={(e) => setBatchImportText(e.target.value)}
                />
                <button
                  onClick={handleBatchImportStudents}
                  className="bg-slate-800 text-white px-5 py-2.5 rounded-xl font-black text-sm shadow-sm hover:bg-slate-900 transition"
                >
                  確認匯入並覆蓋
                </button>
              </div>

              <div className="overflow-x-auto w-full border-2 border-slate-100 rounded-xl">
                <table className="w-full text-center text-sm border-collapse bg-slate-50">
                  <thead className="bg-slate-200 text-slate-700 font-black">
                    <tr>
                      <th className="p-3">座號</th>
                      <th className="p-3 text-left">姓名</th>
                      <th className="p-3">性別</th>
                      <th className="p-3">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {[...currentStudents]
                      .sort((a, b) => a.number - b.number)
                      .map((s) => (
                        <tr key={s.id} className="hover:bg-white transition">
                          <td className="p-3 font-bold text-slate-700">{s.number}</td>
                          <td className="p-3 font-black text-slate-900 text-left">{s.name}</td>
                          <td className="p-3 font-bold text-slate-500">{s.gender === 'M' ? '男' : '女'}</td>
                          <td className="p-3">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditStudentModal(s)}
                                className="text-xs bg-blue-50 text-blue-700 px-3 py-1.5 rounded-lg border border-blue-200 font-black hover:bg-blue-100 transition shadow-sm"
                              >
                                ✏️ 編輯
                              </button>
                              <button
                                onClick={() => {
                                  if (currentCohort?.locked) return;
                                  showConfirm(`確定從「${displayClassName}」刪除 ${s.number}號 ${s.name}？`, () => {
                                    const filtered = (studentsDB[activeCohortId] || []).filter(
                                      (stu) => stu.number !== s.number
                                    );
                                    setStudentsDB((prev) => ({ ...prev, [activeCohortId]: filtered }));
                                    triggerSaveCohortData(
                                      activeCohortId,
                                      filtered,
                                      scoresDB[activeCohortId] || {},
                                      teacherNotes,
                                      true
                                    );
                                  });
                                }}
                                className="text-xs bg-rose-50 text-rose-600 px-3 py-1.5 rounded-lg border border-rose-200 font-black hover:bg-rose-100 transition shadow-sm"
                              >
                                刪除
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    {currentStudents.length === 0 && (
                      <tr>
                        <td colSpan={4} className="p-6 text-slate-400 font-bold">
                          目前無學生資料，請由上方批次匯入。
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
