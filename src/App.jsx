import React, { useState, useEffect, useRef, useMemo } from 'react';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, getDocs, deleteDoc, collection, onSnapshot } from 'firebase/firestore';
import {
  Clock, Users, Grid, Briefcase, ClipboardList, Printer, Plus, Trash2, Edit3,
  Check, X, AlertTriangle, Download, Save, Lock, Unlock, RefreshCw,
  Upload, ArrowUpDown, BookX, Sparkles, Shield, Calendar,
  RotateCcw, UserPlus, KeyRound, Database, Pin, BarChart3, Settings, CheckSquare
} from 'lucide-react';

// ============================================================================
// Firebase 初始化設定 (直接鎖定連線至您的 recordthings-a8ea0 專案)
// ============================================================================
const firebaseConfig = {
  apiKey: "AIzaSyBS_AbwtMzzELoAgx66asphq0sGW0OoL6c",
  authDomain: "recordthings-a8ea0.firebaseapp.com",
  projectId: "recordthings-a8ea0",
  storageBucket: "recordthings-a8ea0.firebasestorage.app",
  messagingSenderId: "446954206198",
  appId: "1:446954206198:web:80bc5a1356f026fa738dd7"
};

let app = null;
let auth = null;
let db = null;
try {
  app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
  auth = getAuth(app);
  db = getFirestore(app);
} catch (e) {
  console.warn('Firebase init failed, using local fallback:', e);
}

const ENV_APP_ID = typeof __app_id !== 'undefined' && __app_id ? __app_id : 'homeroom-affairs-db';
const DEFAULT_ADMIN_PASSWORD = '8888';

const getMetaRef = (source) => {
  if (source.mode === 'root') return doc(db, 'globalSettings', 'meta');
  return doc(db, 'artifacts', source.appId, 'public', 'data', 'globalSettings', 'meta');
};

const getClassCollectionRef = (source) => {
  if (source.mode === 'root') return collection(db, 'classData');
  return collection(db, 'artifacts', source.appId, 'public', 'data', 'classData');
};

const getClassDocRef = (source, className) => {
  if (source.mode === 'root') return doc(db, 'classData', className);
  return doc(db, 'artifacts', source.appId, 'public', 'data', 'classData', className);
};

// ============================================================================
// 預設資料與資料淨化工具函數
// ============================================================================
const DEFAULT_CLASSES = ['803班', '703班'];
const DEFAULT_LAYOUT = { gridRows: 6, gridCols: 6, blockedSeats: [] };

const DEFAULT_ROLES = [
  { id: 'c1', type: '幹部', name: '班長', assignees: [] },
  { id: 'c2', type: '幹部', name: '副班長', assignees: [] },
  { id: 'c3', type: '幹部', name: '風紀股長', assignees: [] },
  { id: 'c4', type: '幹部', name: '學藝股長', assignees: [] },
  { id: 'c5', type: '幹部', name: '總務股長', assignees: [] },
  { id: 'c6', type: '幹部', name: '衛生股長', assignees: [] },
  { id: 'c7', type: '幹部', name: '副衛生股長', assignees: [] },
  { id: 'c8', type: '幹部', name: '體育股長', assignees: [] },
  { id: 'c9', type: '幹部', name: '輔導股長', assignees: [] },
  { id: 'c10', type: '幹部', name: '資訊股長', assignees: [] },
  { id: 'r1', type: '小老師', name: '國文小老師', assignees: [] },
  { id: 'r2', type: '小老師', name: '英文小老師', assignees: [] },
  { id: 'r3', type: '小老師', name: '數學小老師', assignees: [] },
  { id: 'r4', type: '小老師', name: '自然小老師', assignees: [] },
  { id: 'r5', type: '小老師', name: '社會小老師', assignees: [] },
  { id: 'r6', type: '小老師', name: '健體小老師', assignees: [] },
  { id: 'r7', type: '小老師', name: '藝文小老師', assignees: [] },
  { id: 'r8', type: '小老師', name: '綜合小老師', assignees: [] },
  { id: 'r9', type: '小老師', name: '科技小老師', assignees: [] }
];

const DEFAULT_SWEEPS = [
  { id: 's1', type: '內掃', name: '黑板與講台', assignees: [] },
  { id: 's2', type: '內掃', name: '教室掃地', assignees: [] },
  { id: 's3', type: '內掃', name: '教室拖地', assignees: [] },
  { id: 's4', type: '內掃', name: '擦窗戶與窗台', assignees: [] },
  { id: 's5', type: '內掃', name: '整理講桌與櫃子', assignees: [] },
  { id: 's6', type: '外掃', name: '外掃區走廊', assignees: [] },
  { id: 's7', type: '外掃', name: '洗手台清潔', assignees: [] },
  { id: 's8', type: '外掃', name: '倒垃圾與廚餘', assignees: [] },
  { id: 's9', type: '外掃', name: '資源回收分類', assignees: [] }
];

const SAMPLE_STUDENTS = [
  { id: 'st1', number: 1, name: '林小晴', gender: '女', birthday: '2012/12/08', studentPhone: '0912-111-001', parentPhone: '0922-111-001', address: '臺北市松山區民生東路10號', note: '' },
  { id: 'st2', number: 2, name: '陳思妤', gender: '女', birthday: '2012/04/15', studentPhone: '0912-111-002', parentPhone: '0922-111-002', address: '臺北市松山區南京東路22號', note: '' },
  { id: 'st3', number: 3, name: '張雅婷', gender: '女', birthday: '2012/09/20', studentPhone: '0912-111-003', parentPhone: '0922-111-003', address: '臺北市松山區敦化北路55號', note: '對花生過敏' },
  { id: 'st4', number: 4, name: '王品涵', gender: '女', birthday: '2012/12/25', studentPhone: '0912-111-004', parentPhone: '0922-111-004', address: '臺北市松山區光復北路88號', note: '' },
  { id: 'st5', number: 5, name: '李宥希', gender: '女', birthday: '2012/07/11', studentPhone: '0912-111-005', parentPhone: '0922-111-005', address: '臺北市松山區八德路120號', note: '' },
  { id: 'st6', number: 6, name: '吳語彤', gender: '女', birthday: '2012/02/19', studentPhone: '0912-111-006', parentPhone: '0922-111-006', address: '臺北市松山區健康路33號', note: '' },
  { id: 'st21', number: 21, name: '黃宇辰', gender: '男', birthday: '2012/12/03', studentPhone: '0912-222-021', parentPhone: '0933-222-021', address: '臺北市松山區三民路45號', note: '籃球隊' },
  { id: 'st22', number: 22, name: '蔡承翰', gender: '男', birthday: '2012/05/14', studentPhone: '0912-222-022', parentPhone: '0933-222-022', address: '臺北市松山區富錦街66號', note: '' },
  { id: 'st23', number: 23, name: '劉柏宇', gender: '男', birthday: '2012/08/29', studentPhone: '0912-222-023', parentPhone: '0933-222-023', address: '臺北市松山區延壽街18號', note: '' },
  { id: 'st24', number: 24, name: '鄭子軒', gender: '男', birthday: '2012/11/02', studentPhone: '0912-222-024', parentPhone: '0933-222-024', address: '臺北市松山區新中街9號', note: '' },
  { id: 'st25', number: 25, name: '許哲維', gender: '男', birthday: '2012/01/17', studentPhone: '0912-222-025', parentPhone: '0933-222-025', address: '臺北市松山區塔悠路77號', note: '' },
  { id: 'st26', number: 26, name: '楊冠廷', gender: '男', birthday: '2012/06/30', studentPhone: '0912-222-026', parentPhone: '0933-222-026', address: '臺北市松山區撫遠街51號', note: '' }
];

const sanitizeStr = (val) => {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') return val.name !== undefined ? String(val.name) : JSON.stringify(val);
  return String(val);
};

const ensureArray = (val, fallback = []) => {
  if (Array.isArray(val)) return val;
  if (val && typeof val === 'object') return Object.values(val);
  return fallback;
};

const extractNum = (val) => {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'object') return val.number !== undefined ? Number(val.number) : null;
  const n = Number(val);
  return Number.isNaN(n) ? null : n;
};

const getTodayStr = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const getWeekDates = (dateStr) => {
  const base = new Date(`${dateStr}T00:00:00`);
  const day = base.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(base);
  mon.setDate(base.getDate() + diffToMon);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(mon);
    d.setDate(mon.getDate() + i);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
};

const downloadCSV = (filename, headers, rows) => {
  const escapeCell = (c) => `"${String(c ?? '').replace(/"/g, '""')}"`;
  const csv = '\uFEFF' + [headers, ...rows].map(r => r.map(escapeCell).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

// 深度合併並解析各種舊版輔導紀錄格式
const COUNSEL_FIELD_KEYS = [
  'counselingRecords', 'counseling', 'counselingLogs', 'guidanceRecords',
  'guidanceLogs', 'studentLogs', 'bFormRecords', 'bRecords', 'interviews'
];

const extractAllCounselingRecords = (docData, resolveSeatNum, extraRecords = []) => {
  const collected = [];
  const pushItem = (item, fallbackStuKey = null, sourceKey = '') => {
    if (!item || typeof item !== 'object') return;
    if (Array.isArray(item)) {
      item.forEach(sub => pushItem(sub, fallbackStuKey, sourceKey));
      return;
    }
    const candidateRefs = [
      item.studentNum, item.studentNumber, item.seatNumber, item.stuNum,
      item.studentId, item.stuId, item.number, item.student,
      item.studentName, item.name, item.targetStudent, item.mainStudent,
      fallbackStuKey
    ];
    let resolvedNum = null;
    let firstRawRef = null;
    for (const ref of candidateRefs) {
      if (ref === null || ref === undefined || ref === '') continue;
      if (firstRawRef === null) firstRawRef = ref;
      const matched = resolveSeatNum(ref);
      if (matched !== null) {
        resolvedNum = matched;
        break;
      }
    }

    const rawRelated = ensureArray(item.related).length > 0
      ? ensureArray(item.related)
      : ensureArray(item.relatedStudents).length > 0
        ? ensureArray(item.relatedStudents)
        : ensureArray(item.relatedIds);
    const resolvedRelated = rawRelated.map(resolveSeatNum).filter(v => v !== null);
    const rawType = sanitizeStr(item.type || item.category || (sourceKey.toLowerCase().includes('b') ? 'B表' : ''));
    const normalizedType = rawType.includes('B') || rawType.includes('b') || rawType.includes('正式') ? 'B表' : '日常';
    const content = sanitizeStr(item.content ?? item.summary ?? item.detail ?? item.note ?? item.description ?? item.text);
    const action = sanitizeStr(item.action ?? item.followUp ?? item.followUpAction ?? item.nextStep ?? item.handling ?? item.result);
    if (!content && !action) return;

    collected.push({
      ...item,
      id: item.id ? String(item.id) : `c-${collected.length}-${sanitizeStr(item.date)}-${resolvedNum ?? ''}`,
      studentNum: resolvedNum !== null ? resolvedNum : (firstRawRef !== null ? firstRawRef : null),
      date: sanitizeStr(item.date || item.createdAt || getTodayStr()),
      type: normalizedType,
      content,
      action,
      related: resolvedRelated
    });
  };

  if (docData && typeof docData === 'object') {
    COUNSEL_FIELD_KEYS.forEach(fieldKey => {
      const val = docData[fieldKey];
      if (!val) return;
      if (Array.isArray(val)) {
        val.forEach(item => pushItem(item, null, fieldKey));
      } else if (typeof val === 'object') {
        Object.entries(val).forEach(([k, v]) => {
          if (Array.isArray(v)) {
            v.forEach(item => pushItem(item, k, fieldKey));
          } else if (v && typeof v === 'object') {
            pushItem(v, k, fieldKey);
          }
        });
      }
    });
  }

  extraRecords.forEach(item => pushItem(item, null, 'subcollection'));

  const seen = new Set();
  const deduped = [];
  for (const r of collected) {
    const sig = `${r.date}|${String(r.studentNum ?? '')}|${r.content}|${r.action}`;
    const key = r.id && !r.id.startsWith('c-') ? `id:${r.id}` : `sig:${sig}`;
    if (seen.has(key) || seen.has(`sig:${sig}`)) continue;
    seen.add(key);
    seen.add(`sig:${sig}`);
    deduped.push(r);
  }
  return deduped.sort((a, b) => String(b.date).localeCompare(String(a.date)));
};

// ============================================================================
// 共用列印卡片元件 (職位 45% / 學生 55%，緊湊不跨頁)
// ============================================================================
function PrintableRoleCard({ role, students }) {
  const assignees = ensureArray(role?.assignees);
  return (
    <div className="print-avoid-break flex border border-slate-400 rounded-md overflow-hidden mb-1.5 text-xs bg-white">
      <div className="w-[45%] bg-slate-100 px-2 py-1.5 font-black text-slate-800 border-r border-slate-400 flex items-center">
        <span className="leading-tight">{role.name}</span>
      </div>
      <div className="w-[55%] px-2 py-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-bold text-slate-900">
        {assignees.length === 0 ? (
          <span className="text-slate-300 font-normal">（未指派）</span>
        ) : (
          assignees.map((n, i) => {
            const stu = students.find(s => String(s.number) === String(n));
            return (
              <span key={i} className="whitespace-nowrap">
                {stu ? `${stu.number} ${stu.name}` : n}
              </span>
            );
          })
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 模組 1：早自習點名與聯絡簿看板 (AttendanceBoard)
// ============================================================================
function AttendanceBoard({
  students, seats, blockedSeats, gridCols, attendanceData, onUpdateAttendance,
  classTitle, seatingSourceLabel, showToast, openConfirm, verifyPassword
}) {
  const [now, setNow] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(getTodayStr());
  const [mode, setMode] = useState('late'); // 'late' | 'leave' | 'contact' | 'collect'
  const [isTeacherView, setIsTeacherView] = useState(true);
  const [editingStudent, setEditingStudent] = useState(null);
  const [popEffects, setPopEffects] = useState({});

  // 大屏防誤觸鎖定狀態
  const [isScreenLocked, setIsScreenLocked] = useState(false);
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [unlockPwd, setUnlockPwd] = useState('');
  const [unlockErr, setUnlockErr] = useState('');

  // 收件追蹤狀態
  const [activeCollectionId, setActiveCollectionId] = useState(null);
  const [newCollectionTitle, setNewCollectionTitle] = useState('');

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const records = attendanceData?.records || {};
  const stats = attendanceData?.stats || {};
  const collections = Array.isArray(attendanceData?.collections) ? attendanceData.collections : [];
  const activeCollections = useMemo(() => collections.filter(c => !c.archived), [collections]);
  const activeCollection = useMemo(
    () => activeCollections.find(c => c.id === activeCollectionId) || activeCollections[0] || null,
    [activeCollections, activeCollectionId]
  );

  const todayRecord = records[selectedDate] || { settled: false, noContactBook: false, students: {} };

  const studentMap = useMemo(() => {
    const map = {};
    students.forEach(s => {
      if (s.number !== undefined) map[String(s.number)] = s;
      if (s.id !== undefined) map[String(s.id)] = s;
    });
    return map;
  }, [students]);

  const weeklyLateMap = useMemo(() => {
    const weekDates = getWeekDates(selectedDate);
    const counts = {};
    weekDates.forEach(d => {
      const dayRec = records[d]?.students || {};
      Object.entries(dayRec).forEach(([stuKey, info]) => {
        if (info?.status === 'late') counts[stuKey] = (counts[stuKey] || 0) + 1;
      });
    });
    return counts;
  }, [records, selectedDate]);

  const getStat = (stuKey) => ({
    accumulatedLate: 0,
    runCount: 0,
    streak: 0,
    shields: 0,
    ...(stats[stuKey] || {})
  });

  const timeHMS = now.toLocaleTimeString('zh-TW', { hour12: false });
  const timeHM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const dateLabel = now.toLocaleDateString('zh-TW', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
  });

  const triggerPop = (stuKey, text, tone = 'indigo') => {
    const id = Date.now() + Math.random();
    setPopEffects(prev => ({ ...prev, [stuKey]: { id, text, tone } }));
    setTimeout(() => {
      setPopEffects(prev => (prev[stuKey]?.id === id ? { ...prev, [stuKey]: null } : prev));
    }, 1100);
  };

  const handleToggleNoContactBook = () => {
    if (isScreenLocked) return;
    const nextVal = !todayRecord.noContactBook;
    onUpdateAttendance({
      ...attendanceData,
      records: {
        ...records,
        [selectedDate]: { ...todayRecord, noContactBook: nextVal }
      }
    });
    showToast(nextVal ? '✅ 已設定今日不用繳聯絡簿' : '📓 已恢復今日聯絡簿點名');
  };

  const handleMarkAllContactSubmitted = (submitted) => {
    if (isScreenLocked || todayRecord.noContactBook) return;
    const nextStudents = { ...(todayRecord.students || {}) };
    students.forEach(s => {
      const key = String(s.number);
      const prev = nextStudents[key] || { status: 'ontime', time: '', contactBookSubmitted: false };
      nextStudents[key] = { ...prev, contactBookSubmitted: submitted, contactBookMissing: !submitted };
    });
    onUpdateAttendance({
      ...attendanceData,
      records: { ...records, [selectedDate]: { ...todayRecord, students: nextStudents } }
    });
    showToast(submitted ? '✅ 已將全班標記為聯絡簿已繳交' : '↩️ 已重設聯絡簿繳交狀態');
  };

  const handleAddCollection = (e) => {
    e.preventDefault();
    if (isScreenLocked) return;
    const title = newCollectionTitle.trim();
    if (!title) return;
    const newItem = {
      id: `col-${Date.now()}`,
      title,
      date: selectedDate,
      submitted: [],
      archived: false
    };
    onUpdateAttendance({
      ...attendanceData,
      collections: [newItem, ...collections]
    });
    setActiveCollectionId(newItem.id);
    setNewCollectionTitle('');
    setMode('collect');
    showToast(`📋 已新增收件項目「${title}」，點選座位即可登記已繳交`);
  };

  const handleSeatClick = (student) => {
    if (!student || isScreenLocked) return;
    const key = String(student.number);

    if (mode === 'collect') {
      if (!activeCollection) {
        showToast('📋 請先在上方新增或選擇一個收件項目');
        return;
      }
      const prevSubmitted = ensureArray(activeCollection.submitted).map(String);
      const exists = prevSubmitted.includes(key);
      const nextSubmitted = exists ? prevSubmitted.filter(n => n !== key) : [...prevSubmitted, key];
      const nextCollections = collections.map(c =>
        c.id === activeCollection.id ? { ...c, submitted: nextSubmitted } : c
      );
      onUpdateAttendance({ ...attendanceData, collections: nextCollections });
      triggerPop(key, exists ? '⏳ 改回未交' : '✅ 已收件！', exists ? 'amber' : 'emerald');
      return;
    }

    const currentDayStudents = { ...(todayRecord.students || {}) };
    const prev = currentDayStudents[key] || { status: 'ontime', time: '', contactBookSubmitted: false };
    const next = { ...prev };

    if (mode === 'late') {
      if (prev.status === 'late') {
        next.status = 'ontime';
        next.time = '';
        triggerPop(key, '✨ 恢復準時！', 'emerald');
      } else {
        next.status = 'late';
        next.time = timeHM;
        triggerPop(key, `⏰ ${timeHM} 遲到囉`, 'rose');
      }
    } else if (mode === 'leave') {
      if (prev.status === 'leave') {
        next.status = 'ontime';
        triggerPop(key, '✨ 取消請假', 'emerald');
      } else {
        next.status = 'leave';
        next.time = '';
        triggerPop(key, '🏥 好好休息~', 'violet');
      }
    } else if (mode === 'contact') {
      if (todayRecord.noContactBook) {
        showToast('今天已設定「不用繳聯絡簿」喔！');
        return;
      }
      const nowSubmitted = !prev.contactBookSubmitted;
      next.contactBookSubmitted = nowSubmitted;
      next.contactBookMissing = !nowSubmitted;
      triggerPop(key, nowSubmitted ? '📓 聯絡簿已交！' : '⏳ 改回未交', nowSubmitted ? 'emerald' : 'amber');
    }

    currentDayStudents[key] = next;
    onUpdateAttendance({
      ...attendanceData,
      records: { ...records, [selectedDate]: { ...todayRecord, students: currentDayStudents } }
    });
  };

  const handleSettleDay = () => {
    if (isScreenLocked) return;
    if (todayRecord.settled) {
      showToast('這一天已經結算過囉！如需重算請點「解除結算」。');
      return;
    }
    const preSettleStats = JSON.parse(JSON.stringify(stats));
    const newStats = { ...stats };
    const dayStudents = todayRecord.students || {};

    students.forEach(stu => {
      const key = String(stu.number);
      const rec = dayStudents[key] || { status: 'ontime' };
      const st = getStat(key);

      if (rec.status === 'leave') {
        newStats[key] = st;
      } else if (rec.status === 'late') {
        st.streak = 0;
        if (st.shields > 0) {
          st.shields -= 1;
        } else {
          st.accumulatedLate += 1;
          if (st.accumulatedLate >= 2) {
            st.accumulatedLate -= 2;
            st.runCount += 1;
          }
        }
        newStats[key] = st;
      } else {
        st.streak += 1;
        if (st.streak >= 3) {
          st.streak = 0;
          if (st.accumulatedLate > 0) {
            st.accumulatedLate -= 1;
          } else {
            st.shields += 1;
          }
        }
        newStats[key] = st;
      }
    });

    onUpdateAttendance({
      ...attendanceData,
      records: {
        ...records,
        [selectedDate]: {
          ...todayRecord,
          settled: true,
          preSettleStats
        }
      },
      stats: newStats
    });
    showToast(`✨ 已結算 ${selectedDate}！其餘未點名同學皆記為準時。`);
  };

  const handleUndoSettle = () => {
    if (isScreenLocked) return;
    openConfirm(`確定要解除【${selectedDate}】的結算並還原結算前的累積狀態嗎？`, () => {
      const restoredStats = todayRecord.preSettleStats ? todayRecord.preSettleStats : stats;
      const nextDayRec = { ...todayRecord, settled: false };
      delete nextDayRec.preSettleStats;
      onUpdateAttendance({
        ...attendanceData,
        records: { ...records, [selectedDate]: nextDayRec },
        stats: restoredStats
      });
      showToast(`↩️ 已解除 ${selectedDate} 結算`);
    });
  };

  const handleCompleteRun = (e, student) => {
    e.stopPropagation();
    if (isScreenLocked) return;
    const key = String(student.number);
    const st = getStat(key);
    if (st.runCount <= 0) return;
    openConfirm(`確定 ${student.number}號 ${student.name} 已完成 1 趟「🏃 N+3」跑操場嗎？`, () => {
      onUpdateAttendance({
        ...attendanceData,
        stats: { ...stats, [key]: { ...st, runCount: st.runCount - 1 } }
      });
      showToast(`✅ 已核銷 ${student.number}號 ${student.name} 的 1 趟 N+3！`);
    });
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!editingStudent || isScreenLocked) return;
    const { key, status, time, contactBookSubmitted, accumulatedLate, runCount, streak, shields } = editingStudent;
    onUpdateAttendance({
      ...attendanceData,
      records: {
        ...records,
        [selectedDate]: {
          ...todayRecord,
          students: {
            ...(todayRecord.students || {}),
            [key]: { status, time, contactBookSubmitted, contactBookMissing: !contactBookSubmitted }
          }
        }
      },
      stats: {
        ...stats,
        [key]: {
          accumulatedLate: Math.max(0, Number(accumulatedLate) || 0),
          runCount: Math.max(0, Number(runCount) || 0),
          streak: Math.max(0, Math.min(2, Number(streak) || 0)),
          shields: Math.max(0, Number(shields) || 0)
        }
      }
    });
    setEditingStudent(null);
    showToast('✅ 已手動更新該生紀錄');
  };

  const handleUnlockSubmit = (e) => {
    e.preventDefault();
    if (verifyPassword && verifyPassword(unlockPwd.trim())) {
      setIsScreenLocked(false);
      setShowUnlockModal(false);
      setUnlockPwd('');
      setUnlockErr('');
      showToast('🔓 已解除大屏防誤觸鎖定');
    } else {
      setUnlockErr('導師密碼錯誤，無法解除鎖定');
    }
  };

  const handleExportCSV = () => {
    const headers = ['座號', '姓名', `${selectedDate}狀態`, '抵達時間', '聯絡簿狀態', '本週遲到', '目前累積遲到', '待跑(N+3)趟數', '連續準時天數', '預存抵銷券'];
    const rows = students.map(s => {
      const key = String(s.number);
      const rec = todayRecord.students?.[key] || { status: 'ontime', time: '', contactBookSubmitted: false };
      const st = getStat(key);
      const contactLabel = todayRecord.noContactBook ? '今日免收' : rec.status === 'leave' ? '請假' : rec.contactBookSubmitted ? '已繳交' : '未繳交';
      return [
        s.number, s.name,
        rec.status === 'late' ? '遲到' : rec.status === 'leave' ? '請假' : '準時',
        rec.time || '', contactLabel,
        weeklyLateMap[key] || 0, st.accumulatedLate, st.runCount, st.streak, st.shields
      ];
    });
    downloadCSV(`${classTitle}_早自習點名_${selectedDate}.csv`, headers, rows);
    showToast('📥 已匯出點名統計 CSV');
  };

  const displaySeats = useMemo(() => {
    const list = seats.map((val, idx) => ({
      idx,
      isBlocked: blockedSeats.includes(idx),
      student: val !== null ? studentMap[String(val)] : null
    }));
    return isTeacherView ? [...list].reverse() : list;
  }, [seats, blockedSeats, studentMap, isTeacherView]);

  const seatedSet = new Set(seats.filter(v => v !== null).map(String));
  const unseatedStudents = students.filter(s => !seatedSet.has(String(s.number)));

  const dayValues = Object.values(todayRecord.students || {});
  const todayLateCount = dayValues.filter(x => x.status === 'late').length;
  const todayLeaveCount = dayValues.filter(x => x.status === 'leave').length;
  const todayLateList = useMemo(() => {
    return students
      .map(s => ({ student: s, rec: todayRecord.students?.[String(s.number)] }))
      .filter(item => item.rec?.status === 'late');
  }, [students, todayRecord]);
  const todayUnsubmittedContactList = useMemo(() => {
    if (todayRecord.noContactBook) return [];
    return students.filter(s => {
      const rec = todayRecord.students?.[String(s.number)];
      return rec?.status !== 'leave' && !rec?.contactBookSubmitted;
    });
  }, [students, todayRecord]);
  const todayContactUnsubmittedCount = todayUnsubmittedContactList.length;

  const handleQuickSubmitContact = (student) => {
    if (isScreenLocked || todayRecord.noContactBook) return;
    const key = String(student.number);
    const prev = todayRecord.students?.[key] || { status: 'ontime', time: '' };
    onUpdateAttendance({
      ...attendanceData,
      records: {
        ...records,
        [selectedDate]: {
          ...todayRecord,
          students: {
            ...(todayRecord.students || {}),
            [key]: { ...prev, contactBookSubmitted: true, contactBookMissing: false }
          }
        }
      }
    });
    triggerPop(key, '📓 聯絡簿已交！', 'emerald');
  };

  const renderCard = (student, keyId) => {
    const key = String(student.number);
    const rec = todayRecord.students?.[key] || { status: 'ontime', time: '', contactBookSubmitted: false };
    const st = getStat(key);
    const weekLate = weeklyLateMap[key] || 0;
    const isBoy = student.gender === '男';
    const pop = popEffects[key];
    const isCollected = activeCollection ? ensureArray(activeCollection.submitted).map(String).includes(key) : false;

    // 清晰且不雜亂的莫蘭迪男女區分
    const cardBg =
      rec.status === 'late'
        ? 'bg-[#F5E4E4] border-[#976666] ring-2 ring-[#976666]/40 shadow-sm'
        : rec.status === 'leave'
        ? 'bg-[#E9E9EF] border-[#8E8E98]'
        : isBoy
        ? 'bg-[#DCE5EC] border-[#6D8294] hover:border-[#4F6578] hover:shadow-md'
        : 'bg-[#F2E2E1] border-[#B88685] hover:border-[#976666] hover:shadow-md';

    const numBadgeStyle = isBoy
      ? 'bg-[#5C7488] text-white'
      : 'bg-[#A87271] text-white';

    const popColor =
      pop?.tone === 'rose' ? 'bg-[#976666] text-white' :
      pop?.tone === 'amber' ? 'bg-[#DBD2C9] text-[#5C4E42] border border-[#BEBEBE]' :
      pop?.tone === 'violet' ? 'bg-[#93939B] text-white' :
      'bg-[#738A75] text-white';

    return (
      <div
        key={keyId}
        onClick={() => handleSeatClick(student)}
        className={`relative p-2.5 rounded-2xl border-2 transition-all duration-150 select-none flex flex-col justify-between min-h-[116px] ${
          isScreenLocked ? 'cursor-default' : 'cursor-pointer active:scale-95'
        } ${cardBg}`}
      >
        {pop && (
          <div className={`pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 z-20 px-2.5 py-0.5 rounded-full text-[11px] font-black shadow-lg whitespace-nowrap animate-bounce ${popColor}`}>
            {pop.text}
          </div>
        )}

        {!isScreenLocked && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setEditingStudent({
                key, name: student.name, status: rec.status, time: rec.time || '',
                contactBookSubmitted: !!rec.contactBookSubmitted, ...st
              });
            }}
            title="手動微調"
            className="absolute top-1.5 right-1.5 p-1 rounded-lg text-[#7A848D]/70 hover:text-[#3F454A] hover:bg-white/70 transition"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
        )}

        <div className={isScreenLocked ? '' : 'pr-5'}>
          <div className="flex items-center gap-1.5">
            <span className={`px-1.5 py-0.5 text-xs font-black rounded-lg ${numBadgeStyle}`}>
              {student.number}
            </span>
            <span className={`font-black text-sm truncate ${isBoy ? 'text-[#2D3D4A]' : 'text-[#523434]'}`}>
              {student.name}
            </span>
          </div>

          <div className="flex flex-wrap gap-1 mt-1.5">
            {rec.status === 'late' && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[11px] font-black bg-[#976666] text-white">
                ⏰ {rec.time || '遲到'}
              </span>
            )}
            {rec.status === 'leave' && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[11px] font-black bg-[#8A8A96] text-white">
                🏥 請假
              </span>
            )}
            {!todayRecord.noContactBook && rec.status !== 'leave' && (
              rec.contactBookSubmitted ? (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[11px] font-black bg-[#738A75] text-white">
                  📓 已交
                </span>
              ) : mode === 'contact' ? (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[11px] font-black bg-white/85 text-[#8A5B5B] border border-[#C09D9B]">
                  📓 未交
                </span>
              ) : null
            )}
            {mode === 'collect' && activeCollection && (
              isCollected ? (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[11px] font-black bg-[#5C7488] text-white">
                  ✅ 已收件
                </span>
              ) : (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[11px] font-black bg-white/90 text-[#976666] border border-[#976666]/50">
                  ⏳ 未交
                </span>
              )
            )}
          </div>
        </div>

        <div className="mt-2 pt-1.5 border-t border-black/10 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#555F67]">
            <span>本週:{weekLate}</span>
            <span className={st.accumulatedLate > 0 ? 'text-[#976666] font-black' : 'text-[#7A848D]'}>累積:{st.accumulatedLate}/2</span>
          </div>
          <div className="flex items-center justify-between gap-1 flex-wrap">
            <span title={`連續準時 ${st.streak}/3 天`} className="text-[11px] font-black text-[#4F6151] bg-white/75 px-1.5 py-0.5 rounded-md tracking-tighter">
              {'⭐'.repeat(Math.min(3, st.streak))}{'☆'.repeat(Math.max(0, 3 - st.streak))}
            </span>
            {st.shields > 0 && (
              <span title="預存抵銷券" className="inline-flex items-center gap-0.5 text-[11px] font-black text-[#4E5A64] bg-white/75 px-1.5 py-0.5 rounded-md">
                <Shield className="w-3 h-3" />×{st.shields}
              </span>
            )}
            {st.runCount > 0 && (
              isScreenLocked ? (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-black text-white bg-[#976666] px-1.5 py-0.5 rounded-md">
                  🏃 N+3{st.runCount > 1 ? ` ×${st.runCount}` : ''}
                </span>
              ) : (
                <button
                  onClick={(e) => handleCompleteRun(e, student)}
                  title="點擊核銷已完成 1 趟跑操場"
                  className="inline-flex items-center gap-0.5 text-[11px] font-black text-white bg-[#976666] hover:bg-[#7F5252] px-1.5 py-0.5 rounded-md shadow-sm transition"
                >
                  🏃 N+3{st.runCount > 1 ? ` ×${st.runCount}` : ''}
                </button>
              )
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-r from-[#6D7B87] via-[#838791] to-[#98A89A] rounded-3xl p-5 text-white shadow-md flex flex-col lg:flex-row items-center justify-between gap-4 border border-[#CCD2CC]/60">
        <div className="flex items-center gap-4">
          <div className="bg-white/20 backdrop-blur-md p-3.5 rounded-2xl">
            <Clock className="w-10 h-10 text-white" />
          </div>
          <div>
            <div className="text-sm font-bold text-white/95 tracking-wide flex flex-wrap items-center gap-2">
              <span>☀️ {classTitle} 早自習到校看板・{dateLabel}</span>
              <span className="px-2 py-0.5 rounded-full bg-white/20 text-xs font-black">
                📌 {seatingSourceLabel || '最新座位表'}
              </span>
              {isScreenLocked && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#976666] text-white text-xs font-black">
                  🔒 大屏鎖定展示中
                </span>
              )}
            </div>
            <div className="text-5xl sm:text-6xl font-black tracking-wider font-mono drop-shadow-sm">
              {timeHMS}
            </div>
            <div className="text-xs font-bold text-white/90 mt-1 flex flex-wrap items-center gap-2.5">
              <span>✨ 集滿 ⭐⭐⭐ 消 1 次遲到或存 🛡️ 盾牌</span>
              <span className="bg-[#5C7488] px-2 py-0.5 rounded-full">男生</span>
              <span className="bg-[#A87271] px-2 py-0.5 rounded-full">女生</span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="bg-white/20 backdrop-blur-md px-4 py-2 rounded-2xl text-center min-w-[84px]">
            <div className="text-xs font-bold text-white/90">今日遲到</div>
            <div className="text-2xl font-black">{todayLateCount}</div>
          </div>
          <div className="bg-white/20 backdrop-blur-md px-4 py-2 rounded-2xl text-center min-w-[84px]">
            <div className="text-xs font-bold text-white/90">今日請假</div>
            <div className="text-2xl font-black">{todayLeaveCount}</div>
          </div>
          <div className="bg-white/20 backdrop-blur-md px-4 py-2 rounded-2xl text-center min-w-[96px]">
            <div className="text-xs font-bold text-white/90">聯絡簿未交</div>
            <div className="text-2xl font-black">{todayRecord.noContactBook ? '免收' : todayContactUnsubmittedCount}</div>
          </div>
        </div>
      </div>

      {/* 控制列（鎖定時轉為唯讀提示列） */}
      {isScreenLocked ? (
        <div className="bg-[#EFECE6] rounded-2xl p-3.5 border-2 border-[#C09D9B] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-black text-[#6D4D4D]">
            <Lock className="w-4 h-4 text-[#976666]" />
            <span>大屏防誤觸鎖定中：學生可檢視時間、座位與未繳名單，但無法點擊修改任何資料。</span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setIsTeacherView(v => !v)} className="px-3 py-1.5 rounded-xl bg-white border border-[#DBD2C9] text-[#5B656E] font-bold text-xs flex items-center gap-1">
              <ArrowUpDown className="w-3.5 h-3.5" /> {isTeacherView ? '講台視角' : '學生視角'}
            </button>
            <button
              onClick={() => { setUnlockPwd(''); setUnlockErr(''); setShowUnlockModal(true); }}
              className="px-4 py-1.5 rounded-xl bg-[#976666] hover:bg-[#7F5252] text-white font-black text-xs flex items-center gap-1.5 shadow-sm"
            >
              <Unlock className="w-3.5 h-3.5" /> 老師輸入密碼解鎖
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-[#FAF8F5] rounded-2xl p-3.5 shadow-sm border border-[#DBD2C9] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={() => setMode('late')} className={`px-3.5 py-2 rounded-xl font-bold text-sm transition flex items-center gap-1.5 ${mode === 'late' ? 'bg-[#976666] text-white shadow-md' : 'bg-[#F4EBEB] text-[#835555] hover:bg-[#EBDDDD]'}`}>
                ⏰ 點選遲到
              </button>
              <button onClick={() => setMode('leave')} className={`px-3.5 py-2 rounded-xl font-bold text-sm transition flex items-center gap-1.5 ${mode === 'leave' ? 'bg-[#8A8A96] text-white shadow-md' : 'bg-[#EFEFF2] text-[#6B6B73] hover:bg-[#E4E4E9]'}`}>
                🏥 點選請假
              </button>
              <button onClick={() => setMode('contact')} className={`px-3.5 py-2 rounded-xl font-bold text-sm transition flex items-center gap-1.5 ${mode === 'contact' ? 'bg-[#738A75] text-white shadow-md' : 'bg-[#EEF2EE] text-[#4F6151] hover:bg-[#E1E8E1]'}`}>
                <CheckSquare className="w-4 h-4" /> 聯絡簿點名（點＝已交）
              </button>
              <button onClick={() => setMode('collect')} className={`px-3.5 py-2 rounded-xl font-bold text-sm transition flex items-center gap-1.5 ${mode === 'collect' ? 'bg-[#5C7488] text-white shadow-md' : 'bg-[#E9EFF4] text-[#4A6072] hover:bg-[#DCE6EE]'}`}>
                📋 收件追蹤 ({activeCollections.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
                <Calendar className="w-4 h-4 text-indigo-500" />
                <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="bg-transparent text-sm font-bold text-slate-700 outline-none" />
              </div>
              <button onClick={() => setIsTeacherView(v => !v)} className="px-3 py-2 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-bold text-sm flex items-center gap-1.5 transition">
                <ArrowUpDown className="w-4 h-4" /> {isTeacherView ? '講台視角' : '學生視角'}
              </button>
              {!todayRecord.settled ? (
                <button onClick={handleSettleDay} className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-black text-sm flex items-center gap-1.5 shadow-sm transition">
                  <Sparkles className="w-4 h-4" /> 結算今日
                </button>
              ) : (
                <button onClick={handleUndoSettle} className="px-3.5 py-2 rounded-xl bg-emerald-100 hover:bg-amber-100 text-emerald-800 font-black text-sm flex items-center gap-1.5 transition">
                  <RotateCcw className="w-4 h-4" /> 已結算(解除)
                </button>
              )}
              <button
                onClick={() => { setIsScreenLocked(true); showToast('🔒 已鎖定大屏，學生無法修改資料'); }}
                className="px-3.5 py-2 rounded-xl bg-[#976666] hover:bg-[#7F5252] text-white font-black text-sm flex items-center gap-1.5 shadow-sm transition"
              >
                <Lock className="w-4 h-4" /> 鎖定大屏
              </button>
              <button onClick={handleExportCSV} className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm flex items-center gap-1.5 transition">
                <Download className="w-4 h-4" /> 匯出
              </button>
            </div>
          </div>

          {/* 聯絡簿專屬工具列 */}
          {mode === 'contact' && (
            <div className="pt-2.5 border-t border-[#E6DFD6] flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#555F67]">
                {todayRecord.noContactBook
                  ? '🌿 今日已設為「不用繳聯絡簿」，系統不會列入未交提醒。'
                  : `📓 點選下方座位代表「已繳交聯絡簿」，目前尚有 ${todayContactUnsubmittedCount} 位未交（請假自動略過）。`}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!todayRecord.noContactBook && (
                  <>
                    <button onClick={() => handleMarkAllContactSubmitted(true)} className="px-3 py-1.5 rounded-xl bg-[#EEF2EE] hover:bg-[#DFE7DF] text-[#4F6151] font-black text-xs">
                      全部標記已交
                    </button>
                    <button onClick={() => handleMarkAllContactSubmitted(false)} className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs">
                      重設未交
                    </button>
                  </>
                )}
                <button
                  onClick={handleToggleNoContactBook}
                  className={`px-3.5 py-1.5 rounded-xl font-black text-xs transition ${
                    todayRecord.noContactBook
                      ? 'bg-[#738A75] text-white'
                      : 'bg-[#EFEAE3] hover:bg-[#E4DDD4] text-[#6B5C4D] border border-[#C7B9A9]'
                  }`}
                >
                  {todayRecord.noContactBook ? '✓ 今日不用繳聯絡簿（點此恢復）' : '🚫 今天不用繳聯絡簿'}
                </button>
              </div>
            </div>
          )}

          {/* 收件追蹤專屬工具列 */}
          {mode === 'collect' && (
            <div className="pt-2.5 border-t border-[#E6DFD6] flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {activeCollections.length === 0 ? (
                  <span className="text-xs font-bold text-slate-400">尚未建立今日收件項目，請在右側新增（例如：同意書、回條）</span>
                ) : (
                  activeCollections.map(col => {
                    const submittedCnt = ensureArray(col.submitted).length;
                    const unsubCnt = Math.max(0, students.length - submittedCnt);
                    const isActive = activeCollection?.id === col.id;
                    return (
                      <button
                        key={col.id}
                        onClick={() => setActiveCollectionId(col.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black border transition ${
                          isActive ? 'bg-[#5C7488] text-white border-[#5C7488] shadow-sm' : 'bg-white text-[#4A5056] border-[#DBD2C9] hover:border-[#7A848D]'
                        }`}
                      >
                        📋 {col.title}（未交 {unsubCnt}）
                      </button>
                    );
                  })
                )}
              </div>
              <form onSubmit={handleAddCollection} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newCollectionTitle}
                  onChange={e => setNewCollectionTitle(e.target.value)}
                  placeholder="輸入要收的項目（如：同意書）"
                  className="bg-white border border-[#DBD2C9] rounded-xl px-3 py-1.5 text-xs font-bold outline-none focus:border-[#5C7488] w-48"
                />
                <button type="submit" className="px-3 py-1.5 rounded-xl bg-[#5C7488] hover:bg-[#4A6072] text-white font-black text-xs flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5" /> 新增收件
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* 置頂焦點名單：今日遲到 & 聯絡簿未交（大屏鎖定時同樣清晰顯示） */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="bg-[#F5ECEC] border-2 border-[#C09D9B] rounded-2xl p-3.5 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-black text-[#835555]">
              ⏰ 今日遲到名單 ({todayLateList.length} 人)
            </span>
            {todayLateList.length > 0 && (
              <span className="text-[11px] font-bold text-[#976666]">依抵達時間紀錄</span>
            )}
          </div>
          {todayLateList.length === 0 ? (
            <div className="text-xs font-black text-[#4F6151] bg-white/75 px-3 py-2 rounded-xl border border-[#CCD2CC]">
              🎉 太棒了！目前全員準時到校
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {todayLateList.map(({ student, rec }) => (
                <span
                  key={student.id}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#976666] text-white text-xs font-black shadow-sm"
                >
                  <span>{student.number}號 {student.name}</span>
                  {rec?.time && (
                    <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-[10px] font-mono">
                      {rec.time}
                    </span>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#F4EFE8] border-2 border-[#C7B9A9] rounded-2xl p-3.5 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-black text-[#6B5C4D]">
              📓 聯絡簿尚未繳交 ({todayRecord.noContactBook ? '今日免收' : `${todayUnsubmittedContactList.length} 人`})
            </span>
            {!isScreenLocked && !todayRecord.noContactBook && todayUnsubmittedContactList.length > 0 && (
              <span className="text-[11px] font-bold text-[#8A7763]">點擊名字可直接標記已交</span>
            )}
          </div>
          {todayRecord.noContactBook ? (
            <div className="text-xs font-black text-[#4F6151] bg-white/75 px-3 py-2 rounded-xl border border-[#CCD2CC]">
              🌿 今日已設定不用繳交聯絡簿
            </div>
          ) : todayUnsubmittedContactList.length === 0 ? (
            <div className="text-xs font-black text-[#4F6151] bg-white/75 px-3 py-2 rounded-xl border border-[#CCD2CC]">
              🎉 全班聯絡簿皆已繳交完畢！
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
              {todayUnsubmittedContactList.map(student => (
                isScreenLocked ? (
                  <span
                    key={student.id}
                    className="inline-flex items-center px-2.5 py-1 rounded-xl bg-white border border-[#C7B9A9] text-[#5C4E42] text-xs font-black"
                  >
                    {student.number}號 {student.name}
                  </span>
                ) : (
                  <button
                    key={student.id}
                    onClick={() => handleQuickSubmitContact(student)}
                    title="點擊標記聯絡簿已繳交"
                    className="inline-flex items-center px-2.5 py-1 rounded-xl bg-white hover:bg-[#738A75] hover:text-white hover:border-[#738A75] border border-[#C7B9A9] text-[#5C4E42] text-xs font-black transition shadow-sm"
                  >
                    {student.number}號 {student.name}
                  </button>
                )
              ))}
            </div>
          )}
        </div>
      </div>

      {!isTeacherView && (
        <div className="text-center py-2 bg-[#CCD2CC] text-[#4A544B] font-black rounded-2xl tracking-widest text-sm">
          🧑‍🏫 講台 / 黑板方向
        </div>
      )}

      <div className="overflow-x-auto pb-2">
        <div className="grid gap-2.5 min-w-[600px]" style={{ gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))` }}>
          {displaySeats.map(slot => {
            if (slot.isBlocked) {
              return (
                <div key={`b-${slot.idx}`} className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-100/60 flex items-center justify-center text-xs text-slate-400 font-bold min-h-[116px]">
                  走道
                </div>
              );
            }
            if (!slot.student) {
              return (
                <div key={`e-${slot.idx}`} className="rounded-2xl border-2 border-dashed border-slate-200 bg-white/60 flex items-center justify-center text-xs text-slate-300 font-bold min-h-[116px]">
                  空位
                </div>
              );
            }
            return renderCard(slot.student, `s-${slot.idx}`);
          })}
        </div>
      </div>

      {isTeacherView && (
        <div className="text-center py-2 bg-[#7A848D] text-white font-black rounded-2xl tracking-widest text-sm shadow-sm">
          👩‍🏫 講台位置（老師往下看視角）
        </div>
      )}

      {unseatedStudents.length > 0 && (
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <div className="text-xs font-black text-slate-500 mb-2.5">尚未排入座位表的學生 ({unseatedStudents.length} 人)</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
            {unseatedStudents.map(s => renderCard(s, `u-${s.number}`))}
          </div>
        </div>
      )}

      {/* 大屏解鎖密碼彈窗 */}
      {showUnlockModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleUnlockSubmit} className="bg-white rounded-3xl p-6 w-full max-w-xs shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-800 flex items-center gap-1.5"><Unlock className="w-4 h-4 text-[#976666]" /> 解除大屏鎖定</h3>
              <button type="button" onClick={() => setShowUnlockModal(false)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-2 text-sm">
              <input
                type="password"
                autoFocus
                required
                value={unlockPwd}
                onChange={e => setUnlockPwd(e.target.value)}
                placeholder="請輸入導師密碼"
                className="w-full border-2 border-slate-200 rounded-xl p-2.5 font-bold outline-none focus:border-[#7A848D]"
              />
              {unlockErr && <p className="text-xs font-bold text-[#976666]">{unlockErr}</p>}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowUnlockModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-xs">取消</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#976666] text-white font-black text-xs">解鎖</button>
            </div>
          </form>
        </div>
      )}

      {editingStudent && !isScreenLocked && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveEdit} className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-800">✏️ 修改 {editingStudent.key}號 {editingStudent.name}</h3>
              <button type="button" onClick={() => setEditingStudent(null)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <label className="block"><span className="font-bold text-slate-600">今日狀態</span>
                <select value={editingStudent.status} onChange={e => setEditingStudent({ ...editingStudent, status: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 p-2 font-bold">
                  <option value="ontime">準時</option><option value="late">遲到</option><option value="leave">請假</option>
                </select>
              </label>
              <label className="block"><span className="font-bold text-slate-600">抵達時間</span>
                <input type="time" value={editingStudent.time} onChange={e => setEditingStudent({ ...editingStudent, time: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 p-2 font-bold" />
              </label>
              <label className="block"><span className="font-bold text-slate-600">目前累積遲到</span>
                <input type="number" min="0" value={editingStudent.accumulatedLate} onChange={e => setEditingStudent({ ...editingStudent, accumulatedLate: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 p-2 font-bold" />
              </label>
              <label className="block"><span className="font-bold text-slate-600">待跑 (🏃 N+3)</span>
                <input type="number" min="0" value={editingStudent.runCount} onChange={e => setEditingStudent({ ...editingStudent, runCount: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 p-2 font-bold" />
              </label>
              <label className="block"><span className="font-bold text-slate-600">連續準時 (0~2)</span>
                <input type="number" min="0" max="2" value={editingStudent.streak} onChange={e => setEditingStudent({ ...editingStudent, streak: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 p-2 font-bold" />
              </label>
              <label className="block"><span className="font-bold text-slate-600">預存抵銷券 (🛡️)</span>
                <input type="number" min="0" value={editingStudent.shields} onChange={e => setEditingStudent({ ...editingStudent, shields: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 p-2 font-bold" />
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm font-bold text-[#4F6151] bg-[#EEF2EE] p-2.5 rounded-xl cursor-pointer">
              <input type="checkbox" checked={editingStudent.contactBookSubmitted} onChange={e => setEditingStudent({ ...editingStudent, contactBookSubmitted: e.target.checked })} className="w-4 h-4 accent-[#738A75]" />
              📓 今日聯絡簿已繳交
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingStudent(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm">取消</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 text-white font-bold text-sm hover:bg-indigo-700">儲存修改</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 模組 1B：後台早自習出缺勤與收件追蹤總覽 (AttendanceAdminReport)
// ============================================================================
function AttendanceAdminReport({
  students, attendanceData, onUpdateAttendance, classTitle, showToast, openConfirm
}) {
  const [subTab, setSubTab] = useState('summary');
  const [filterMode, setFilterMode] = useState('all');
  const [sortBy, setSortBy] = useState('number');
  const [newColInput, setNewColInput] = useState('');

  const records = attendanceData?.records || {};
  const stats = attendanceData?.stats || {};
  const collections = Array.isArray(attendanceData?.collections) ? attendanceData.collections : [];
  const activeCollections = collections.filter(c => !c.archived);
  const todayStr = getTodayStr();
  const todayRec = records[todayStr] || { settled: false, noContactBook: false, students: {} };
  const weekDates = useMemo(() => getWeekDates(todayStr), [todayStr]);
  const thisMonthPrefix = todayStr.slice(0, 7);

  // 今日聯絡簿未交名單
  const todayUnsubmittedContact = useMemo(() => {
    if (todayRec.noContactBook) return [];
    return students.filter(s => {
      const info = todayRec.students?.[String(s.number)];
      return info?.status !== 'leave' && !info?.contactBookSubmitted;
    });
  }, [students, todayRec]);

  const handleMarkContactLateSubmit = (stu) => {
    const key = String(stu.number);
    const prev = todayRec.students?.[key] || { status: 'ontime', time: '' };
    onUpdateAttendance({
      ...attendanceData,
      records: {
        ...records,
        [todayStr]: {
          ...todayRec,
          students: {
            ...(todayRec.students || {}),
            [key]: { ...prev, contactBookSubmitted: true, contactBookMissing: false }
          }
        }
      }
    });
    showToast(`✅ 已補登 ${stu.number}號 ${stu.name} 繳交今日聯絡簿`);
  };

  const handleToggleCollectionSubmit = (colId, stu) => {
    const key = String(stu.number);
    const nextCols = collections.map(c => {
      if (c.id !== colId) return c;
      const list = ensureArray(c.submitted).map(String);
      const exists = list.includes(key);
      return { ...c, submitted: exists ? list.filter(n => n !== key) : [...list, key] };
    });
    onUpdateAttendance({ ...attendanceData, collections: nextCols });
    showToast(`✅ 已標記 ${stu.number}號 ${stu.name} 繳交`);
  };

  const handleAddBackendCollection = (e) => {
    e.preventDefault();
    const title = newColInput.trim();
    if (!title) return;
    const item = { id: `col-${Date.now()}`, title, date: todayStr, submitted: [], archived: false };
    onUpdateAttendance({ ...attendanceData, collections: [item, ...collections] });
    setNewColInput('');
    showToast(`📋 已新增收件追蹤「${title}」`);
  };

  const handleArchiveCollection = (col) => {
    openConfirm(`將「${col.title}」標記為已完成並歸檔隱藏嗎？`, () => {
      onUpdateAttendance({
        ...attendanceData,
        collections: collections.map(c => c.id === col.id ? { ...c, archived: true } : c)
      });
      showToast(`✅ 已歸檔「${col.title}」`);
    });
  };

  const handleDeleteCollection = (col) => {
    openConfirm(`確定永久刪除收件項目「${col.title}」嗎？`, () => {
      onUpdateAttendance({
        ...attendanceData,
        collections: collections.filter(c => c.id !== col.id)
      });
      showToast(`🗑️ 已刪除「${col.title}」`);
    });
  };

  const studentSummaries = useMemo(() => {
    return students.map(s => {
      const key = String(s.number);
      const st = { accumulatedLate: 0, runCount: 0, streak: 0, shields: 0, ...(stats[key] || {}) };
      let weekLate = 0, monthLate = 0, totalLate = 0, totalLeave = 0, weekContact = 0, totalContact = 0;

      Object.entries(records).forEach(([dateKey, dayRec]) => {
        const info = dayRec?.students?.[key];
        if (info?.status === 'late') {
          totalLate += 1;
          if (weekDates.includes(dateKey)) weekLate += 1;
          if (dateKey.startsWith(thisMonthPrefix)) monthLate += 1;
        } else if (info?.status === 'leave') {
          totalLeave += 1;
        }
        if (!dayRec?.noContactBook && info?.status !== 'leave') {
          const isUnfinished = info ? (info.contactBookSubmitted === false || info.contactBookMissing === true) : false;
          if (isUnfinished) {
            totalContact += 1;
            if (weekDates.includes(dateKey)) weekContact += 1;
          }
        }
      });

      return { ...s, ...st, weekLate, monthLate, totalLate, totalLeave, weekContact, totalContact };
    });
  }, [students, records, stats, weekDates, thisMonthPrefix]);

  const filteredSummaries = useMemo(() => {
    let list = [...studentSummaries];
    if (filterMode === 'alert') list = list.filter(s => s.runCount > 0 || s.accumulatedLate > 0 || s.weekLate > 0);
    else if (filterMode === 'contact') list = list.filter(s => s.totalContact > 0);

    if (sortBy === 'run') list.sort((a, b) => (b.runCount - a.runCount) || (b.accumulatedLate - a.accumulatedLate) || (a.number - b.number));
    else if (sortBy === 'weekLate') list.sort((a, b) => (b.weekLate - a.weekLate) || (b.totalLate - a.totalLate) || (a.number - b.number));
    else list.sort((a, b) => a.number - b.number);
    return list;
  }, [studentSummaries, filterMode, sortBy]);

  const dailyList = useMemo(() => {
    return Object.entries(records)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([dateKey, dayRec]) => {
        const stuMap = dayRec?.students || {};
        const lates = [];
        const leaves = [];
        const unsubmittedContacts = [];
        students.forEach(stu => {
          const info = stuMap[String(stu.number)];
          const label = `${stu.number}號 ${stu.name}`;
          if (info?.status === 'late') lates.push({ label, time: info.time || '' });
          if (info?.status === 'leave') leaves.push(label);
          if (!dayRec?.noContactBook && info?.status !== 'leave' && !info?.contactBookSubmitted) {
            unsubmittedContacts.push(label);
          }
        });
        return { dateKey, settled: !!dayRec?.settled, noContactBook: !!dayRec?.noContactBook, lates, leaves, contacts: unsubmittedContacts };
      });
  }, [records, students]);

  const totalPendingRuns = studentSummaries.reduce((acc, s) => acc + s.runCount, 0);
  const runnersList = studentSummaries.filter(s => s.runCount > 0);
  const totalWeekLates = studentSummaries.reduce((acc, s) => acc + s.weekLate, 0);
  const totalShieldHolders = studentSummaries.filter(s => s.shields > 0).length;

  const handleClearRun = (stu) => {
    openConfirm(`確定核銷 ${stu.number}號 ${stu.name} 已完成 1 趟「🏃 N+3」跑操場嗎？`, () => {
      const key = String(stu.number);
      const prevSt = { accumulatedLate: 0, runCount: 0, streak: 0, shields: 0, ...(stats[key] || {}) };
      onUpdateAttendance({
        ...attendanceData,
        stats: { ...stats, [key]: { ...prevSt, runCount: Math.max(0, prevSt.runCount - 1) } }
      });
      showToast(`✅ 已核銷 ${stu.number}號 ${stu.name} 的 1 趟 N+3`);
    });
  };

  const handleDeleteDayRecord = (dateKey) => {
    openConfirm(`確定刪除【${dateKey}】的點名紀錄嗎？（此操作僅移除當日紀錄，不會自動回溯已結算的累積數字）`, () => {
      const nextRecords = { ...records };
      delete nextRecords[dateKey];
      onUpdateAttendance({ ...attendanceData, records: nextRecords });
      showToast(`🗑️ 已刪除 ${dateKey} 的紀錄`);
    });
  };

  const handleExportSummary = () => {
    const headers = ['座號', '姓名', '性別', '本週遲到', '本月遲到', '累計遲到總次數', '目前未抵銷遲到', '待跑(N+3)趟數', '連續準時', '預存盾牌', '本週聯絡簿未交', '累計聯絡簿未交', '累計請假'];
    const rows = studentSummaries.map(s => [
      s.number, s.name, s.gender, s.weekLate, s.monthLate, s.totalLate,
      s.accumulatedLate, s.runCount, s.streak, s.shields, s.weekContact, s.totalContact, s.totalLeave
    ]);
    downloadCSV(`${classTitle}_早自習出缺勤總表_${todayStr}.csv`, headers, rows);
    showToast('📥 已匯出全班出缺勤總表 CSV');
  };

  return (
    <div className="space-y-5">
      {/* 後台待辦收件與聯絡簿未交提醒中心 */}
      <div className="bg-white rounded-3xl p-5 border-2 border-[#C7B9A9] shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-slate-800 flex items-center gap-2">
              📋 後台待追蹤提醒：今日聯絡簿 ＆ 各項未繳名單
            </h3>
            <p className="text-xs font-bold text-slate-400">點擊任一位尚未繳交的學生，即可直接補登為「已繳交」</p>
          </div>
          <form onSubmit={handleAddBackendCollection} className="flex items-center gap-1.5">
            <input
              type="text"
              value={newColInput}
              onChange={e => setNewColInput(e.target.value)}
              placeholder="新增要收的項目（如：回條）"
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold outline-none focus:border-indigo-500 w-48"
            />
            <button type="submit" className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white font-black text-xs flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" /> 新增收件
            </button>
          </form>
        </div>

        {/* 今日聯絡簿未交區塊 */}
        <div className="p-3.5 rounded-2xl bg-[#F4EFE8] border border-[#DBD2C9]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="text-xs font-black text-[#6B5C4D]">
              📓 今日 ({todayStr}) 聯絡簿尚未繳交：{todayRec.noContactBook ? '今日設定為免收 🌿' : `${todayUnsubmittedContact.length} 人`}
            </span>
          </div>
          {!todayRec.noContactBook && (
            todayUnsubmittedContact.length === 0 ? (
              <div className="text-xs font-black text-[#4F6151]">🎉 全班今日聯絡簿已全數繳齊！</div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {todayUnsubmittedContact.map(stu => (
                  <button
                    key={stu.id}
                    onClick={() => handleMarkContactLateSubmit(stu)}
                    title="點擊補登已繳交"
                    className="px-2.5 py-1 rounded-xl bg-white hover:bg-[#738A75] hover:text-white border border-[#C7B9A9] text-xs font-black text-[#5C4E42] transition"
                  >
                    {stu.number}號 {stu.name}
                  </button>
                ))}
              </div>
            )
          )}
        </div>

        {/* 各項收件追蹤清單 */}
        {activeCollections.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeCollections.map(col => {
              const submittedSet = new Set(ensureArray(col.submitted).map(String));
              const unsubmitted = students.filter(s => !submittedSet.has(String(s.number)));
              return (
                <div key={col.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-black text-sm text-slate-800">📋 {col.title}</span>
                      <span className="ml-2 text-[11px] font-bold text-slate-400">{col.date}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-black ${unsubmitted.length === 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>
                        {unsubmitted.length === 0 ? '已收齊' : `未交 ${unsubmitted.length} 人`}
                      </span>
                      <button onClick={() => handleArchiveCollection(col)} className="px-2 py-0.5 rounded-lg bg-white border border-slate-300 text-[11px] font-black text-slate-600 hover:bg-emerald-50">歸檔</button>
                      <button onClick={() => handleDeleteCollection(col)} className="p-1 text-slate-400 hover:text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                  {unsubmitted.length === 0 ? (
                    <div className="text-xs font-black text-[#4F6151]">🎉 全班皆已繳交完畢！</div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {unsubmitted.map(stu => (
                        <button
                          key={stu.id}
                          onClick={() => handleToggleCollectionSubmit(col.id, stu)}
                          title="點擊標記已繳交"
                          className="px-2.5 py-1 rounded-xl bg-white hover:bg-[#5C7488] hover:text-white border border-slate-300 text-xs font-black text-slate-700 transition"
                        >
                          {stu.number}號 {stu.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-3xl p-4 border-2 border-orange-200 shadow-sm">
          <div className="text-xs font-black text-orange-600">🏃 待跑操場 (N+3)</div>
          <div className="text-3xl font-black text-slate-800 mt-1">{totalPendingRuns} <span className="text-sm font-bold text-slate-400">趟（{runnersList.length} 人）</span></div>
        </div>
        <div className="bg-white rounded-3xl p-4 border-2 border-rose-200 shadow-sm">
          <div className="text-xs font-black text-rose-600">⏰ 本週遲到人次</div>
          <div className="text-3xl font-black text-slate-800 mt-1">{totalWeekLates} <span className="text-sm font-bold text-slate-400">次</span></div>
        </div>
        <div className="bg-white rounded-3xl p-4 border-2 border-amber-200 shadow-sm">
          <div className="text-xs font-black text-amber-600">📓 今日聯絡簿未交</div>
          <div className="text-3xl font-black text-slate-800 mt-1">{todayRec.noContactBook ? '免收' : todayUnsubmittedContact.length} <span className="text-sm font-bold text-slate-400">{todayRec.noContactBook ? '' : '人'}</span></div>
        </div>
        <div className="bg-white rounded-3xl p-4 border-2 border-indigo-200 shadow-sm">
          <div className="text-xs font-black text-indigo-600">🛡️ 擁有預存抵銷券</div>
          <div className="text-3xl font-black text-slate-800 mt-1">{totalShieldHolders} <span className="text-sm font-bold text-slate-400">位同學</span></div>
        </div>
      </div>

      {runnersList.length > 0 && (
        <div className="bg-orange-50/90 border-2 border-orange-200 rounded-3xl p-4">
          <div className="text-xs font-black text-orange-800 mb-2">🏃 目前待跑操場 (N+3) 名單（點擊直接核銷 1 趟）</div>
          <div className="flex flex-wrap gap-2">
            {runnersList.map(s => (
              <button
                key={s.id}
                onClick={() => handleClearRun(s)}
                className="px-3 py-1.5 rounded-xl bg-white hover:bg-orange-500 hover:text-white border-2 border-orange-300 text-orange-800 font-black text-xs shadow-sm transition flex items-center gap-1.5"
              >
                <span>{s.number}號 {s.name}</span>
                <span className="px-1.5 py-0.5 rounded-md bg-orange-500 text-white text-[11px]">N+3 ×{s.runCount}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white rounded-3xl shadow-sm border border-slate-200/80 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex bg-slate-100 p-1 rounded-2xl">
            <button onClick={() => setSubTab('summary')} className={`px-4 py-2 rounded-xl font-black text-sm ${subTab === 'summary' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}>👥 全班累積總表</button>
            <button onClick={() => setSubTab('daily')} className={`px-4 py-2 rounded-xl font-black text-sm ${subTab === 'daily' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}>📅 每日歷史紀錄 ({dailyList.length})</button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {subTab === 'summary' && (
              <>
                <select value={filterMode} onChange={e => setFilterMode(e.target.value)} className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black text-slate-700 outline-none">
                  <option value="all">顯示全部學生</option>
                  <option value="alert">只看有遲到／待跑</option>
                  <option value="contact">只看有聯絡簿未交</option>
                </select>
                <select value={sortBy} onChange={e => setSortBy(e.target.value)} className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black text-slate-700 outline-none">
                  <option value="number">依座號排序</option>
                  <option value="run">依待跑(N+3)優先</option>
                  <option value="weekLate">依本週遲到優先</option>
                </select>
              </>
            )}
            <button onClick={handleExportSummary} className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-black text-xs flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" /> 匯出總表 CSV
            </button>
          </div>
        </div>

        {subTab === 'summary' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left whitespace-nowrap">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-black text-slate-500">
                <tr>
                  <th className="p-3 text-center">座號</th>
                  <th className="p-3">姓名</th>
                  <th className="p-3 text-center">本週遲到</th>
                  <th className="p-3 text-center">本月遲到</th>
                  <th className="p-3 text-center">目前累積</th>
                  <th className="p-3 text-center">待跑 (N+3)</th>
                  <th className="p-3 text-center">連續準時</th>
                  <th className="p-3 text-center">預存盾牌</th>
                  <th className="p-3 text-center">本週/累計聯絡簿未交</th>
                  <th className="p-3 text-center">累計請假</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-bold text-slate-700">
                {filteredSummaries.map(s => (
                  <tr key={s.id} className="hover:bg-indigo-50/30">
                    <td className="p-3 text-center">
                      <span className={`px-2 py-0.5 rounded-lg text-xs font-black ${s.gender === '男' ? 'bg-[#DCE5EC] text-[#2D3D4A]' : 'bg-[#F2E2E1] text-[#523434]'}`}>
                        {s.number}
                      </span>
                    </td>
                    <td className="p-3 font-black text-slate-900">{s.name}</td>
                    <td className="p-3 text-center">
                      <span className={s.weekLate > 0 ? 'px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-black' : 'text-slate-400'}>{s.weekLate}</span>
                    </td>
                    <td className="p-3 text-center text-slate-600">{s.monthLate}</td>
                    <td className="p-3 text-center">
                      <span className={s.accumulatedLate > 0 ? 'text-rose-600 font-black' : 'text-slate-400'}>{s.accumulatedLate} / 2</span>
                    </td>
                    <td className="p-3 text-center">
                      {s.runCount > 0 ? (
                        <button onClick={() => handleClearRun(s)} title="點擊核銷 1 趟" className="px-2.5 py-1 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-black shadow-sm">
                          🏃 N+3 ×{s.runCount}
                        </button>
                      ) : <span className="text-slate-300">-</span>}
                    </td>
                    <td className="p-3 text-center text-xs">{'⭐'.repeat(Math.min(3, s.streak))}{'☆'.repeat(Math.max(0, 3 - s.streak))}</td>
                    <td className="p-3 text-center">
                      {s.shields > 0 ? <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-black text-xs">🛡️ ×{s.shields}</span> : <span className="text-slate-300">-</span>}
                    </td>
                    <td className="p-3 text-center">
                      {s.totalContact > 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-black">📓 {s.weekContact} / {s.totalContact}</span>
                      ) : <span className="text-slate-300">0</span>}
                    </td>
                    <td className="p-3 text-center text-violet-600">{s.totalLeave || '-'}</td>
                  </tr>
                ))}
                {filteredSummaries.length === 0 && (
                  <tr><td colSpan="10" className="p-8 text-center text-xs font-bold text-slate-400">沒有符合條件的學生紀錄</td></tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="space-y-3">
            {dailyList.length === 0 && (
              <div className="text-center py-10 text-xs font-bold text-slate-400">目前尚無每日早自習點名紀錄</div>
            )}
            {dailyList.map(day => (
              <div key={day.dateKey} className="p-4 rounded-2xl border-2 border-slate-200/80 bg-slate-50/50 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-black text-sm text-slate-800">📅 {day.dateKey}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-black ${day.settled ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                      {day.settled ? '✅ 已結算' : '⏳ 尚未結算'}
                    </span>
                    {day.noContactBook && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-[#EEF2EE] text-[#4F6151]">🌿 免收聯絡簿</span>
                    )}
                  </div>
                  <button onClick={() => handleDeleteDayRecord(day.dateKey)} className="text-xs font-bold text-slate-400 hover:text-rose-600 flex items-center gap-1">
                    <Trash2 className="w-3.5 h-3.5" /> 刪除此日
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs font-bold">
                  <div className="bg-white p-2.5 rounded-xl border border-rose-100">
                    <div className="text-rose-600 font-black mb-1">⏰ 遲到 ({day.lates.length})</div>
                    <div className="text-slate-700">{day.lates.length > 0 ? day.lates.map(l => `${l.label}${l.time ? `(${l.time})` : ''}`).join('、') : '全員準時 🎉'}</div>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-violet-100">
                    <div className="text-violet-600 font-black mb-1">🏥 請假 ({day.leaves.length})</div>
                    <div className="text-slate-700">{day.leaves.length > 0 ? day.leaves.join('、') : '無'}</div>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-amber-100">
                    <div className="text-amber-700 font-black mb-1">📓 聯絡簿未交 ({day.noContactBook ? '免收' : day.contacts.length})</div>
                    <div className="text-slate-700">{day.noContactBook ? '今日免收' : day.contacts.length > 0 ? day.contacts.join('、') : '全數繳齊 👍'}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 主應用程式 (App)
// ============================================================================
export default function App() {
  const [dbStatus, setDbStatus] = useState('connecting');
  const [saveStatus, setSaveStatus] = useState('idle');

  const [activeDbSource, setActiveDbSource] = useState({
    label: `artifacts/${ENV_APP_ID}`,
    mode: 'artifacts',
    appId: ENV_APP_ID
  });
  const [dbScanResults, setDbScanResults] = useState([]);
  const [rawDocSummary, setRawDocSummary] = useState({ metaKeys: [], classKeys: [] });
  const [isScanningDb, setIsScanningDb] = useState(true);
  const [showDbModal, setShowDbModal] = useState(false);
  const [customAppIdInput, setCustomAppIdInput] = useState('');

  const [isAdmin, setIsAdmin] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');
  const [classPasswords, setClassPasswords] = useState({});
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginClass, setLoginClass] = useState('803班');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [showChangeCredsModal, setShowChangeCredsModal] = useState(false);
  const [newPasswordInput, setNewPasswordInput] = useState('');

  const [classes, setClasses] = useState(DEFAULT_CLASSES);
  const [deletedClasses, setDeletedClasses] = useState([]);
  const [showClassManagerModal, setShowClassManagerModal] = useState(false);
  const [currentClass, setCurrentClass] = useState('803班');
  const [activeTab, setActiveTab] = useState('attendance');

  const isClassDataReadyRef = useRef(false);
  const isRemoteUpdateRef = useRef(false);

  const [students, setStudents] = useState(SAMPLE_STUDENTS);
  const [layout, setLayout] = useState(DEFAULT_LAYOUT);
  const [seats, setSeats] = useState(() => {
    const arr = Array(36).fill(null);
    SAMPLE_STUDENTS.forEach((s, i) => { arr[i] = s.number; });
    return arr;
  });
  const [lockedSeats, setLockedSeats] = useState([]);
  const [enemies, setEnemies] = useState({});
  const [savedSeatLayouts, setSavedSeatLayouts] = useState([]);
  const [attendanceSeatLayoutId, setAttendanceSeatLayoutId] = useState(null);
  const [roles, setRoles] = useState(DEFAULT_ROLES);
  const [sweeps, setSweeps] = useState(DEFAULT_SWEEPS);
  const [counselingRecords, setCounselingRecords] = useState([]);
  const [attendanceData, setAttendanceData] = useState({ records: {}, stats: {} });

  const [toastMsg, setToastMsg] = useState('');
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, msg: '', onConfirm: null });
  const [promptModal, setPromptModal] = useState({ isOpen: false, title: '', value: '', placeholder: '', onConfirm: null });

  const [seatToolMode, setSeatToolMode] = useState('assign');
  const [selectedStudentNum, setSelectedStudentNum] = useState(null);
  const [selectedSeatIdx, setSelectedSeatIdx] = useState(null);

  const [roleSubTab, setRoleSubTab] = useState('cadre');
  const [selectedRoleStudent, setSelectedRoleStudent] = useState(null);

  const [studentModal, setStudentModal] = useState(null);
  const [showBatchImport, setShowBatchImport] = useState(false);
  const [batchText, setBatchText] = useState('');

  const [counselStudent, setCounselStudent] = useState(null);
  const [counselFilter, setCounselFilter] = useState('全部');
  const [editingCounselId, setEditingCounselId] = useState(null);
  const [counselForm, setCounselForm] = useState({
    date: getTodayStr(), type: '日常', content: '', action: '', related: [], studentNum: null
  });

  const [printMode, setPrintMode] = useState('seating');
  const [printTeacherView, setPrintTeacherView] = useState(false);
  const [customPrintTitle, setCustomPrintTitle] = useState('臺北市立中山國中 803班');
  const [printDate, setPrintDate] = useState(new Date().toLocaleDateString('zh-TW'));

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };
  const openConfirm = (msg, onConfirm) => setConfirmModal({ isOpen: true, msg, onConfirm });
  const openPrompt = (title, defaultVal, onConfirm, placeholder = '') =>
    setPromptModal({ isOpen: true, title, value: defaultVal || '', placeholder, onConfirm });

  // --------------------------------------------------------------------------
  // Firebase 自動掃描舊資料路徑與即時監聽
  // --------------------------------------------------------------------------
  const scanCloudSources = async () => {
    if (!db) {
      setDbStatus('local');
      setIsScanningDb(false);
      isClassDataReadyRef.current = true;
      return;
    }
    setIsScanningDb(true);
    try {
      if (auth) {
        await signInAnonymously(auth).catch(() => {});
      }

      const rawCandidates = [
        { label: `artifacts/${ENV_APP_ID}`, mode: 'artifacts', appId: ENV_APP_ID },
        { label: 'artifacts/homeroom-affairs-db', mode: 'artifacts', appId: 'homeroom-affairs-db' },
        { label: 'artifacts/default-app-id', mode: 'artifacts', appId: 'default-app-id' },
        { label: 'artifacts/teacher-class-manager', mode: 'artifacts', appId: 'teacher-class-manager' },
        { label: '根目錄 (classData)', mode: 'root', appId: 'root' }
      ];
      const seen = new Set();
      const candidates = rawCandidates.filter(c => {
        const k = `${c.mode}:${c.appId}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });

      const results = [];
      for (const cand of candidates) {
        try {
          const snap = await getDocs(getClassCollectionRef(cand));
          const classDocs = [];
          let totalStudents = 0;
          let totalCounsel = 0;
          snap.forEach(d => {
            const data = d.data() || {};
            const stuCount = ensureArray(data.students).length || ensureArray(data.mockStudents).length;
            const counselCount = extractAllCounselingRecords(data, extractNum).length;
            totalStudents += stuCount;
            totalCounsel += counselCount;
            classDocs.push({ name: d.id, stuCount, counselCount });
          });
          results.push({ ...cand, classDocs, totalStudents, totalCounsel, error: '' });
        } catch (err) {
          results.push({ ...cand, classDocs: [], totalStudents: 0, totalCounsel: 0, error: err?.message || '讀取失敗' });
        }
      }

      setDbScanResults(results);

      const best = [...results].sort((a, b) =>
        ((b.totalStudents + b.totalCounsel) - (a.totalStudents + a.totalCounsel)) ||
        (b.classDocs.length - a.classDocs.length)
      )[0];
      if (best && (best.totalStudents > 0 || best.totalCounsel > 0 || best.classDocs.length > 0)) {
        const chosenSource = { label: best.label, mode: best.mode, appId: best.appId };
        setActiveDbSource(chosenSource);
        let hiddenSet = new Set();
        let metaList = [];
        try {
          const metaSnap = await getDoc(getMetaRef(chosenSource));
          if (metaSnap.exists()) {
            const md = metaSnap.data() || {};
            metaList = ensureArray(md.classes).map(sanitizeStr).filter(Boolean);
            hiddenSet = new Set(ensureArray(md.deletedClasses).map(sanitizeStr));
          }
        } catch (_) {}

        const foundNames = best.classDocs.map(x => x.name).filter(n => !hiddenSet.has(n));
        const finalList = metaList.length > 0
          ? metaList.filter(n => !hiddenSet.has(n))
          : foundNames;
        if (finalList.length > 0) {
          setClasses(finalList);
          setCurrentClass(finalList[0]);
        }
        setDbStatus('connected');
      } else {
        setDbStatus(results.some(r => !r.error) ? 'connected' : 'local');
      }
    } catch (e) {
      console.warn('Cloud scan error:', e);
      setDbStatus('local');
    } finally {
      setIsScanningDb(false);
    }
  };

  useEffect(() => {
    scanCloudSources();
  }, []);

  useEffect(() => {
    if (!db || isScanningDb) return;
    const metaRef = getMetaRef(activeDbSource);
    const unsub = onSnapshot(metaRef, (snap) => {
      setDbStatus('connected');
      if (snap.exists()) {
        const data = snap.data() || {};
        setRawDocSummary(prev => ({ ...prev, metaKeys: Object.keys(data) }));
        const delList = ensureArray(data.deletedClasses).map(sanitizeStr).filter(Boolean);
        setDeletedClasses(delList);
        const delSet = new Set(delList);
        const list = ensureArray(data.classes).map(sanitizeStr).filter(c => c && !delSet.has(c));
        if (list.length > 0) {
          setClasses(list);
          setCurrentClass(prev => (list.includes(prev) ? prev : list[0]));
        }
        const globalPwd = data.password ?? data.adminPassword ?? data.passcode ?? data.pin ?? data.adminCreds?.password;
        if (globalPwd !== undefined && globalPwd !== null && String(globalPwd).trim() !== '') {
          setAdminPassword(String(globalPwd));
        }
        const mergedClassPwds = {};
        [data.passwords, data.classPasswords, data.passcodes, data.pins].forEach(obj => {
          if (obj && typeof obj === 'object') {
            Object.entries(obj).forEach(([k, v]) => {
              if (v !== undefined && v !== null && String(v).trim() !== '') {
                mergedClassPwds[k] = String(v);
              }
            });
          }
        });
        if (Object.keys(mergedClassPwds).length > 0) {
          setClassPasswords(prev => ({ ...prev, ...mergedClassPwds }));
        }
      } else {
        setDoc(metaRef, { classes: DEFAULT_CLASSES }, { merge: true }).catch(() => {});
      }
    }, (err) => {
      console.warn('Meta read error:', err);
      setDbStatus('local');
      isClassDataReadyRef.current = true;
    });
    return () => unsub();
  }, [activeDbSource, isScanningDb]);

  useEffect(() => {
    setCustomPrintTitle(`臺北市立中山國中 ${currentClass}`);
    if (!db || isScanningDb) return;
    isClassDataReadyRef.current = false;

    const classRef = getClassDocRef(activeDbSource, currentClass);
    const unsub = onSnapshot(classRef, async (snap) => {
      setDbStatus('connected');
      isRemoteUpdateRef.current = true;

      if (snap.exists()) {
        const d = snap.data() || {};
        setRawDocSummary(prev => ({
          ...prev,
          classKeys: Object.keys(d).map(k => {
            const v = d[k];
            const info = Array.isArray(v) ? `陣列(${v.length})` : (v && typeof v === 'object' ? `物件(${Object.keys(v).length}鍵)` : typeof v);
            return `${k}: ${info}`;
          })
        }));

        const docPwd = d.password ?? d.passcode ?? d.pin ?? d.loginPassword;
        if (docPwd !== undefined && docPwd !== null && String(docPwd).trim() !== '') {
          setClassPasswords(prev => ({ ...prev, [currentClass]: String(docPwd) }));
        }

        const rawStu = ensureArray(d.students).length > 0 ? ensureArray(d.students) : ensureArray(d.mockStudents);
        const parsedStudents = rawStu.map(s => ({
          id: s.id || String(s.number),
          number: Number(s.number),
          name: sanitizeStr(s.name),
          gender: s.gender === '男' || s.gender === '女' ? s.gender : (Number(s.number) <= 20 ? '女' : '男'),
          birthday: sanitizeStr(s.birthday),
          studentPhone: sanitizeStr(s.studentPhone),
          parentPhone: sanitizeStr(s.parentPhone || s.parentPhone1),
          address: sanitizeStr(s.address),
          note: sanitizeStr(s.note)
        }));
        setStudents(parsedStudents);

        const idToNum = {};
        const nameToNum = {};
        parsedStudents.forEach(s => {
          idToNum[String(s.id)] = s.number;
          if (s.name) nameToNum[s.name.trim()] = s.number;
        });
        const resolveSeatNum = (val) => {
          if (val === null || val === undefined || val === '') return null;
          if (typeof val === 'object') {
            if (val.number !== undefined) return extractNum(val.number);
            if (val.id !== undefined && idToNum[String(val.id)] !== undefined) return idToNum[String(val.id)];
            if (val.name && nameToNum[String(val.name).trim()] !== undefined) return nameToNum[String(val.name).trim()];
          }
          const str = String(val).trim();
          if (idToNum[str] !== undefined) return idToNum[str];
          if (nameToNum[str] !== undefined) return nameToNum[str];
          const directNum = extractNum(str);
          if (directNum !== null) return directNum;
          for (const [stuName, num] of Object.entries(nameToNum)) {
            if (stuName.length >= 2 && str.includes(stuName)) return num;
          }
          const leadingMatch = str.match(/^0*(\d{1,2})(?:號|\s|$)/);
          if (leadingMatch) return Number(leadingMatch[1]);
          return null;
        };

        const loadedLayout = d.layout || DEFAULT_LAYOUT;
        setLayout(loadedLayout);
        const total = (loadedLayout.gridRows || 6) * (loadedLayout.gridCols || 6);
        const rawSeats = ensureArray(d.seats);
        setSeats(rawSeats.length === total ? rawSeats.map(resolveSeatNum) : Array(total).fill(null));
        setLockedSeats(ensureArray(d.lockedSeats));
        setEnemies(d.enemies && typeof d.enemies === 'object' ? d.enemies : {});
        setSavedSeatLayouts(ensureArray(d.savedSeatLayouts));
        setAttendanceSeatLayoutId(d.attendanceSeatLayoutId || null);

        let loadedRoles = ensureArray(d.roles);
        if (loadedRoles.length === 0 && (d.cadres || d.reps)) {
          loadedRoles = [
            ...ensureArray(d.cadres).map((r, i) => ({ ...r, id: r.id || `c-${i}`, type: '幹部' })),
            ...ensureArray(d.reps).map((r, i) => ({ ...r, id: r.id || `r-${i}`, type: '小老師' }))
          ];
        }
        setRoles(loadedRoles.length > 0 ? loadedRoles : DEFAULT_ROLES);
        setSweeps(ensureArray(d.sweeps).length > 0 ? ensureArray(d.sweeps) : DEFAULT_SWEEPS);

        let subColRecords = [];
        try {
          for (const subName of ['counselingRecords', 'counseling', 'counselingLogs']) {
            const subSnap = await getDocs(collection(classRef, subName));
            subSnap.forEach(sd => subColRecords.push({ id: sd.id, ...(sd.data() || {}) }));
          }
        } catch (_) {}

        const mergedCounseling = extractAllCounselingRecords(d, resolveSeatNum, subColRecords);
        setCounselingRecords(mergedCounseling);
        setAttendanceData(d.attendanceData && typeof d.attendanceData === 'object' ? d.attendanceData : { records: {}, stats: {} });
      } else {
        setRawDocSummary(prev => ({ ...prev, classKeys: [] }));
        setStudents([]);
        setLayout(DEFAULT_LAYOUT);
        setSeats(Array(36).fill(null));
        setLockedSeats([]);
        setEnemies({});
        setSavedSeatLayouts([]);
        setAttendanceSeatLayoutId(null);
        setRoles(DEFAULT_ROLES);
        setSweeps(DEFAULT_SWEEPS);
        setCounselingRecords([]);
        setAttendanceData({ records: {}, stats: {} });
      }

      isClassDataReadyRef.current = true;
      setTimeout(() => { isRemoteUpdateRef.current = false; }, 200);
    }, (err) => {
      console.warn('Class read error:', err);
      setDbStatus('local');
      isClassDataReadyRef.current = true;
    });

    return () => unsub();
  }, [activeDbSource, isScanningDb, currentClass]);

  useEffect(() => {
    if (!db || isScanningDb || !isClassDataReadyRef.current || isRemoteUpdateRef.current) return;
    setSaveStatus('saving');
    const timer = setTimeout(() => {
      const classRef = getClassDocRef(activeDbSource, currentClass);
      setDoc(classRef, {
        students, layout, seats, lockedSeats, enemies,
        savedSeatLayouts, attendanceSeatLayoutId, roles, sweeps, counselingRecords, attendanceData
      }, { merge: true })
        .then(() => setSaveStatus('saved'))
        .catch(() => setDbStatus('local'));
    }, 900);
    return () => clearTimeout(timer);
  }, [activeDbSource, isScanningDb, currentClass, students, layout, seats, lockedSeats, enemies, savedSeatLayouts, attendanceSeatLayoutId, roles, sweeps, counselingRecords, attendanceData]);

  const sortedStudents = useMemo(
    () => [...students].sort((a, b) => Number(a.number) - Number(b.number)),
    [students]
  );

  const activeAttendanceSeating = useMemo(() => {
    if (attendanceSeatLayoutId) {
      const found = savedSeatLayouts.find(x => x.id === attendanceSeatLayoutId);
      if (found) {
        return {
          seats: ensureArray(found.seats),
          blockedSeats: ensureArray(found.layout?.blockedSeats),
          gridCols: found.layout?.gridCols || 6,
          label: `指定：${found.name}`
        };
      }
    }
    return {
      seats,
      blockedSeats: layout.blockedSeats || [],
      gridCols: layout.gridCols || 6,
      label: '最新座位表'
    };
  }, [attendanceSeatLayoutId, savedSeatLayouts, seats, layout]);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    const targetClass = loginClass || currentClass;
    const validPasswords = new Set();

    if (classPasswords[targetClass]) validPasswords.add(String(classPasswords[targetClass]));
    if (adminPassword) validPasswords.add(String(adminPassword));

    if (db && !classPasswords[targetClass]) {
      try {
        const snap = await getDoc(getClassDocRef(activeDbSource, targetClass));
        if (snap.exists()) {
          const d = snap.data() || {};
          const docPwd = d.password ?? d.passcode ?? d.pin ?? d.loginPassword;
          if (docPwd !== undefined && docPwd !== null && String(docPwd).trim() !== '') {
            validPasswords.add(String(docPwd));
            setClassPasswords(prev => ({ ...prev, [targetClass]: String(docPwd) }));
          }
        }
      } catch (_) {}
    }

    if (validPasswords.size === 0) {
      validPasswords.add(DEFAULT_ADMIN_PASSWORD);
    }

    if (validPasswords.has(loginPassword.trim())) {
      if (targetClass !== currentClass) setCurrentClass(targetClass);
      setIsAdmin(true);
      setShowLoginModal(false);
      setLoginPassword('');
      setLoginError('');
      showToast(`🔓 已登入【${targetClass}】導師後台！`);
    } else {
      setLoginError('密碼錯誤！若不確定舊密碼或換了資料庫路徑，可點右上角「雲端已連線」檢查。');
    }
  };

  const handleLogoutAdmin = () => {
    setIsAdmin(false);
    setActiveTab('attendance');
    showToast('🔒 已鎖定回早自習快速點名模式');
  };

  const handleSaveNewCreds = (e) => {
    e.preventDefault();
    const pwd = newPasswordInput.trim();
    if (!pwd) return;
    setClassPasswords(prev => ({ ...prev, [currentClass]: pwd }));
    if (db) {
      setDoc(getClassDocRef(activeDbSource, currentClass), { password: pwd }, { merge: true }).catch(() => {});
      setDoc(getMetaRef(activeDbSource), { classPasswords: { [currentClass]: pwd } }, { merge: true }).catch(() => {});
    }
    setNewPasswordInput('');
    setShowChangeCredsModal(false);
    showToast(`✅ 已更新【${currentClass}】導師密碼`);
  };

  const verifyCurrentPassword = (pwd) => {
    const valid = new Set();
    if (classPasswords[currentClass]) valid.add(String(classPasswords[currentClass]));
    if (adminPassword) valid.add(String(adminPassword));
    if (valid.size === 0) valid.add(DEFAULT_ADMIN_PASSWORD);
    return valid.has(String(pwd));
  };

  const handleAddClass = () => {
    openPrompt('請輸入新班級名稱（例如：804班）', '', (name) => {
      const clean = name.trim();
      if (!clean) return;
      if (classes.includes(clean)) { showToast('❌ 此班級已存在'); return; }
      const next = [...classes, clean];
      const nextDeleted = deletedClasses.filter(c => c !== clean);
      setClasses(next);
      setDeletedClasses(nextDeleted);
      setCurrentClass(clean);
      if (db) {
        setDoc(getMetaRef(activeDbSource), { classes: next, deletedClasses: nextDeleted }, { merge: true }).catch(() => {});
      }
      showToast(`✅ 已新增並切換至【${clean}】`);
    }, '例如：804班');
  };

  const handleDeleteClass = (targetName) => {
    if (classes.length <= 1) {
      showToast('⚠️ 至少需保留一個班級');
      return;
    }
    openConfirm(`確定要刪除【${targetName}】嗎？\n刪除後將從選單與雲端移除，不會再自動出現。`, async () => {
      const next = classes.filter(c => c !== targetName);
      const nextDeleted = Array.from(new Set([...deletedClasses, targetName]));
      setClasses(next);
      setDeletedClasses(nextDeleted);
      if (currentClass === targetName && next.length > 0) {
        setCurrentClass(next[0]);
      }
      if (db) {
        await setDoc(getMetaRef(activeDbSource), { classes: next, deletedClasses: nextDeleted }, { merge: true }).catch(() => {});
        await deleteDoc(getClassDocRef(activeDbSource, targetName)).catch(() => {});
      }
      showToast(`🗑️ 已刪除班級【${targetName}】`);
    });
  };

  const handleResizeGrid = (rows, cols) => {
    const newTotal = rows * cols;
    setLayout(prev => ({
      gridRows: rows,
      gridCols: cols,
      blockedSeats: (prev.blockedSeats || []).filter(i => i < newTotal)
    }));
    setSeats(prev => {
      const next = Array(newTotal).fill(null);
      for (let i = 0; i < Math.min(prev.length, newTotal); i++) next[i] = prev[i];
      return next;
    });
    setLockedSeats(prev => prev.filter(i => i < newTotal));
    showToast(`✅ 座位網格已調整為 ${rows} × ${cols}`);
  };

  const toggleEnemyPair = (numA, numB) => {
    if (numA === numB) return;
    setEnemies(prev => {
      const next = { ...prev };
      const kA = String(numA), kB = String(numB);
      const listA = ensureArray(next[kA]);
      const listB = ensureArray(next[kB]);
      if (listA.includes(numB)) {
        next[kA] = listA.filter(n => n !== numB);
        next[kB] = listB.filter(n => n !== numA);
      } else {
        next[kA] = [...listA, numB];
        next[kB] = listB.includes(numA) ? listB : [...listB, numA];
      }
      return next;
    });
  };

  const handleSeatGridClick = (idx) => {
    const blocked = layout.blockedSeats || [];
    if (seatToolMode === 'block') {
      const isBlocked = blocked.includes(idx);
      const nextBlocked = isBlocked ? blocked.filter(i => i !== idx) : [...blocked, idx];
      setLayout(prev => ({ ...prev, blockedSeats: nextBlocked }));
      if (!isBlocked) {
        setLockedSeats(prev => prev.filter(i => i !== idx));
        setSeats(prev => prev.map((v, i) => i === idx ? null : v));
      }
      return;
    }
    if (seatToolMode === 'lock') {
      if (seats[idx] === null) { showToast('請先排入學生再鎖定釘子戶'); return; }
      setLockedSeats(prev => prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx]);
      return;
    }
    if (seatToolMode === 'enemy') {
      if (seats[idx] === null) return;
      if (selectedStudentNum === null) setSelectedStudentNum(seats[idx]);
      else if (selectedStudentNum === seats[idx]) setSelectedStudentNum(null);
      else toggleEnemyPair(selectedStudentNum, seats[idx]);
      return;
    }

    if (blocked.includes(idx)) { showToast('🚫 此格為限制走道'); return; }
    const next = [...seats];
    if (selectedStudentNum !== null) {
      if (lockedSeats.includes(idx)) { showToast('🔒 此座位已鎖定'); return; }
      const oldIdx = next.indexOf(selectedStudentNum);
      if (oldIdx !== -1 && !lockedSeats.includes(oldIdx)) next[oldIdx] = null;
      next[idx] = selectedStudentNum;
      setSeats(next);
      setSelectedStudentNum(null);
      setSelectedSeatIdx(null);
      return;
    }
    if (selectedSeatIdx === null) {
      if (next[idx] !== null) setSelectedSeatIdx(idx);
    } else if (selectedSeatIdx === idx) {
      setSelectedSeatIdx(null);
    } else {
      if (lockedSeats.includes(idx) || lockedSeats.includes(selectedSeatIdx)) {
        showToast('🔒 釘子戶座位無法互換');
        setSelectedSeatIdx(null);
        return;
      }
      [next[selectedSeatIdx], next[idx]] = [next[idx], next[selectedSeatIdx]];
      setSeats(next);
      setSelectedSeatIdx(null);
    }
  };

  const runSeatByNumber = () => {
    const next = [...seats];
    const lockedNums = lockedSeats.map(i => next[i]).filter(n => n !== null);
    const pool = sortedStudents.filter(s => !lockedNums.includes(s.number));
    let p = 0;
    for (let i = 0; i < next.length; i++) {
      if (!layout.blockedSeats?.includes(i) && !lockedSeats.includes(i)) {
        next[i] = pool[p] ? pool[p++].number : null;
      }
    }
    setSeats(next);
    showToast('✅ 已依座號順序排位');
  };

  const runBoyGirlSeats = () => {
    const next = [...seats];
    const lockedNums = lockedSeats.map(i => next[i]).filter(n => n !== null);
    const pool = sortedStudents.filter(s => !lockedNums.includes(s.number));
    const boys = pool.filter(s => s.gender === '男');
    const girls = pool.filter(s => s.gender === '女');
    let b = 0, g = 0, useBoy = true;
    for (let i = 0; i < next.length; i++) {
      if (layout.blockedSeats?.includes(i) || lockedSeats.includes(i)) continue;
      if (useBoy && b < boys.length) next[i] = boys[b++].number;
      else if (!useBoy && g < girls.length) next[i] = girls[g++].number;
      else if (b < boys.length) next[i] = boys[b++].number;
      else if (g < girls.length) next[i] = girls[g++].number;
      else next[i] = null;
      useBoy = !useBoy;
    }
    setSeats(next);
    showToast('✅ 已完成男女梅花座排位');
  };

  const runAIShuffle = () => {
    const next = [...seats];
    const lockedNums = lockedSeats.map(i => next[i]).filter(n => n !== null);
    const pool = sortedStudents.filter(s => !lockedNums.includes(s.number)).map(s => s.number);
    const openIndices = [];
    for (let i = 0; i < layout.gridRows * layout.gridCols; i++) {
      if (!layout.blockedSeats?.includes(i) && !lockedSeats.includes(i)) openIndices.push(i);
    }
    if (pool.length === 0) { showToast('⚠️ 沒有可排位的學生'); return; }
    pool.sort(() => Math.random() - 0.5);
    openIndices.forEach((seatIdx, i) => { next[seatIdx] = i < pool.length ? pool[i] : null; });

    const scoreConflicts = (arr) => {
      let score = 0;
      const pos = {};
      arr.forEach((n, i) => { if (n !== null) pos[n] = i; });
      Object.entries(enemies).forEach(([k, list]) => {
        const a = Number(k);
        if (pos[a] === undefined) return;
        const r1 = Math.floor(pos[a] / layout.gridCols), c1 = pos[a] % layout.gridCols;
        ensureArray(list).forEach(b => {
          if (pos[b] === undefined) return;
          const r2 = Math.floor(pos[b] / layout.gridCols), c2 = pos[b] % layout.gridCols;
          if (Math.abs(r1 - r2) <= 1 && Math.abs(c1 - c2) <= 1) score += 1;
        });
      });
      return score;
    };

    let cur = [...next], best = [...cur], bestScore = scoreConflicts(best);
    for (let t = 0; t < 3000 && bestScore > 0; t++) {
      if (openIndices.length < 2) break;
      const i1 = openIndices[Math.floor(Math.random() * openIndices.length)];
      const i2 = openIndices[Math.floor(Math.random() * openIndices.length)];
      if (i1 === i2) continue;
      const trial = [...cur];
      [trial[i1], trial[i2]] = [trial[i2], trial[i1]];
      const s = scoreConflicts(trial);
      if (s <= bestScore) { bestScore = s; best = [...trial]; cur = [...trial]; }
      else if (Math.random() > 0.96) cur = [...trial];
    }
    setSeats(best);
    showToast(bestScore === 0 ? '✨ AI 智慧大風吹完成！完美避開所有九宮格排斥！' : '⚠️ 排斥條件較多，已盡力最佳化排列。');
  };

  const currentTabAssignedSet = useMemo(() => {
    const list = roleSubTab === 'cadre' ? roles.filter(r => r.type === '幹部')
      : roleSubTab === 'rep' ? roles.filter(r => r.type === '小老師')
      : sweeps;
    return new Set(list.flatMap(r => ensureArray(r.assignees).map(String)));
  }, [roleSubTab, roles, sweeps]);

  const handleAssignToRole = (isSweep, roleId) => {
    if (selectedRoleStudent === null) { showToast('👆 請先點選上方任一位學生'); return; }
    const updater = (list) => list.map(r => {
      if (r.id !== roleId) return r;
      const cur = ensureArray(r.assignees);
      if (cur.some(n => String(n) === String(selectedRoleStudent))) return r;
      return { ...r, assignees: [...cur, selectedRoleStudent] };
    });
    if (isSweep) setSweeps(updater);
    else setRoles(updater);
    setSelectedRoleStudent(null);
  };

  const handleRemoveFromRole = (e, isSweep, roleId, stuNum) => {
    e.stopPropagation();
    const updater = (list) => list.map(r => r.id === roleId ? { ...r, assignees: ensureArray(r.assignees).filter(n => String(n) !== String(stuNum)) } : r);
    if (isSweep) setSweeps(updater);
    else setRoles(updater);
  };

  const handleAddRoleItem = (category) => {
    openPrompt(`新增${category}名稱：`, '', (val) => {
      const name = val.trim();
      if (!name) return;
      const item = { id: String(Date.now()), type: category, name, assignees: [] };
      if (category === '內掃' || category === '外掃') setSweeps(prev => [...prev, item]);
      else setRoles(prev => [...prev, item]);
      showToast(`✅ 已新增「${name}」`);
    }, `輸入${category}名稱`);
  };

  const currentMonth = new Date().getMonth() + 1;
  const isBirthdayThisMonth = (b) => {
    if (!b) return false;
    const parts = String(b).split(/[\/\-]/);
    if (parts.length >= 2) {
      const m = parts.length === 3 ? Number(parts[1]) : Number(parts[0]);
      return m === currentMonth;
    }
    return false;
  };

  const handleSaveStudent = (e) => {
    e.preventDefault();
    if (!studentModal) return;
    const num = Number(studentModal.number);
    const name = studentModal.name.trim();
    if (!num || !name) { showToast('❌ 座號與姓名為必填'); return; }
    const stuObj = {
      id: studentModal.isNew ? `st-${Date.now()}-${num}` : studentModal.id,
      number: num,
      name,
      gender: studentModal.gender || '女',
      birthday: studentModal.birthday || '',
      studentPhone: studentModal.studentPhone || '',
      parentPhone: studentModal.parentPhone || '',
      address: studentModal.address || '',
      note: studentModal.note || ''
    };
    if (studentModal.isNew) {
      if (students.some(s => Number(s.number) === num)) {
        showToast(`❌ 座號 ${num} 號已存在`);
        return;
      }
      setStudents(prev => [...prev, stuObj]);
      showToast(`✅ 已新增 ${num}號 ${name}`);
    } else {
      setStudents(prev => prev.map(s => s.id === stuObj.id ? stuObj : s));
      showToast(`✅ 已更新 ${num}號 ${name}`);
    }
    setStudentModal(null);
  };

  const handleBatchImport = () => {
    const lines = batchText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length === 0) { showToast('⚠️ 請先貼上資料'); return; }
    const imported = [];
    lines.forEach((line, idx) => {
      const cols = line.split(/\t|,/).map(c => c.trim());
      const num = Number(cols[0]);
      const name = cols[1];
      if (!num || !name) return;
      imported.push({
        id: `imp-${Date.now()}-${idx}-${num}`,
        number: num,
        name,
        gender: cols[2] === '男' || cols[2] === '女' ? cols[2] : (num <= 20 ? '女' : '男'),
        birthday: cols[3] || '',
        studentPhone: cols[4] || '',
        parentPhone: cols[5] || '',
        address: cols[6] || '',
        note: cols[7] || ''
      });
    });
    if (imported.length === 0) { showToast('❌ 無法解析任何有效名單'); return; }
    setStudents(prev => {
      const map = new Map(prev.map(s => [Number(s.number), s]));
      imported.forEach(s => map.set(Number(s.number), s));
      return Array.from(map.values());
    });
    setBatchText('');
    setShowBatchImport(false);
    showToast(`✅ 成功匯入 ${imported.length} 位學生`);
  };

  const handleSaveCounsel = (e) => {
    e.preventDefault();
    const targetStuNum = counselForm.studentNum !== null && counselForm.studentNum !== undefined
      ? Number(counselForm.studentNum)
      : counselStudent;
    if (targetStuNum === null || targetStuNum === undefined || !counselForm.content.trim()) {
      showToast('❌ 請選擇所屬學生並輸入輔導內容');
      return;
    }
    if (editingCounselId) {
      setCounselingRecords(prev => prev.map(r => r.id === editingCounselId ? {
        ...r,
        studentNum: targetStuNum,
        date: counselForm.date,
        type: counselForm.type,
        content: counselForm.content.trim(),
        action: counselForm.action.trim(),
        related: counselForm.related
      } : r));
      setEditingCounselId(null);
      showToast('✅ 已更新輔導紀錄');
    } else {
      const newRec = {
        id: String(Date.now()),
        studentNum: targetStuNum,
        date: counselForm.date,
        type: counselForm.type,
        content: counselForm.content.trim(),
        action: counselForm.action.trim(),
        related: counselForm.related
      };
      setCounselingRecords(prev => [newRec, ...prev]);
      showToast('✅ 已新增輔導紀錄');
    }
    setCounselForm({ date: getTodayStr(), type: '日常', content: '', action: '', related: [], studentNum: null });
  };

  const handleQuickAssignCounsel = (recId, newStuNum) => {
    const n = Number(newStuNum);
    if (!n) return;
    setCounselingRecords(prev => prev.map(r => r.id === recId ? { ...r, studentNum: n } : r));
    showToast(`✅ 已歸類至 ${n} 號學生`);
  };

  const handleExportCounselCSV = (onlyBForm = false) => {
    const list = onlyBForm ? counselingRecords.filter(r => r.type === 'B表') : counselingRecords;
    const rows = list.map(r => {
      const stu = students.find(s => String(s.number) === String(r.studentNum));
      const relStr = ensureArray(r.related).map(n => {
        const rs = students.find(s => String(s.number) === String(n));
        return rs ? `${rs.number}號${rs.name}` : `${n}號`;
      }).join('、');
      return [
        r.date,
        stu ? `${stu.number}號 ${stu.name}` : `未歸類(${r.studentNum ?? ''})`,
        r.type,
        r.content,
        r.action || '',
        relStr
      ];
    });
    downloadCSV(`${currentClass}_${onlyBForm ? 'B表輔導紀錄' : '全部輔導紀錄'}_${getTodayStr()}.csv`, ['日期', '學生', '類型', '輔導內容', '後續處理', '關聯學生'], rows);
    showToast(`📥 已匯出${onlyBForm ? ' B表' : '全部'}輔導紀錄 CSV`);
  };

  const allRolesAndSweeps = [...roles, ...sweeps];
  const mainHygiene = allRolesAndSweeps.find(r =>
    (r.name.includes('衛生股長') || r.name.includes('正衛生')) && !r.name.includes('副')
  );
  const viceHygiene = allRolesAndSweeps.find(r => r.name.includes('副衛生'));
  const formatLeader = (roleObj) => {
    const list = ensureArray(roleObj?.assignees);
    if (list.length === 0) return '尚未指派';
    return list.map(n => {
      const s = students.find(x => String(x.number) === String(n));
      return s ? `${s.number}號 ${s.name}` : `${n}號`;
    }).join('、');
  };

  return (
    <div className="morandi-theme min-h-screen w-full bg-[#F4F1EC] text-[#3F454A] pb-16">
      <style>{`
        /* 強制滿版顯示（覆蓋 Vite / Vercel 預設 #root 寬度與置中限制） */
        html, body, #root {
          width: 100% !important;
          max-width: none !important;
          margin: 0 !important;
          padding: 0 !important;
          text-align: left !important;
          display: block !important;
        }

        /* 莫蘭迪柔霧色票全站主題 (#999EA2 #93939B #CCD2CC #DBD2C9 #976666 #C09D9B #BEBEBE #7A848D #A9B7AA #DBD4C6) */
        .morandi-theme .bg-white { background-color: #FAF9F6; }
        .morandi-theme .bg-slate-50 { background-color: #F2EFEA; }
        .morandi-theme .bg-slate-100 { background-color: #E7E3DC; }
        .morandi-theme .bg-slate-800 { background-color: #6B737B; }
        .morandi-theme .bg-slate-900 { background-color: #535A61; }
        .morandi-theme .border-slate-200,
        .morandi-theme .border-slate-200\\/80 { border-color: #DBD2C9; }
        .morandi-theme .border-slate-300 { border-color: #BEBEBE; }

        /* 主色系 (Indigo -> #7A848D 霧藍灰) */
        .morandi-theme .bg-indigo-600 { background-color: #7A848D; }
        .morandi-theme .hover\\:bg-indigo-700:hover { background-color: #67717A; }
        .morandi-theme .bg-indigo-50,
        .morandi-theme .bg-indigo-50\\/50,
        .morandi-theme .bg-indigo-50\\/70 { background-color: #ECEFF1; }
        .morandi-theme .bg-indigo-100 { background-color: #DFE4E8; }
        .morandi-theme .text-indigo-600,
        .morandi-theme .text-indigo-700,
        .morandi-theme .text-indigo-800,
        .morandi-theme .text-indigo-900 { color: #5B656E; }
        .morandi-theme .border-indigo-100,
        .morandi-theme .border-indigo-200 { border-color: #CCD2D6; }
        .morandi-theme .border-indigo-400,
        .morandi-theme .border-indigo-500,
        .morandi-theme .border-indigo-600 { border-color: #7A848D; }
        .morandi-theme .border-l-indigo-500 { border-left-color: #7A848D; }

        /* 霧藍 / 男生色系 (Sky -> #999EA2 / #7A848D) */
        .morandi-theme .bg-sky-50,
        .morandi-theme .bg-sky-50\\/50 { background-color: #EDF0F2; }
        .morandi-theme .bg-sky-100 { background-color: #DFE4E8; }
        .morandi-theme .bg-sky-600 { background-color: #7A848D; }
        .morandi-theme .text-sky-700,
        .morandi-theme .text-sky-800 { color: #566069; }
        .morandi-theme .border-sky-200,
        .morandi-theme .border-sky-300,
        .morandi-theme .border-sky-400 { border-color: #999EA2; }

        /* 乾燥玫瑰粉 / 女生色系 (Pink -> #C09D9B) */
        .morandi-theme .bg-pink-50,
        .morandi-theme .bg-pink-50\\/50 { background-color: #F6EFEF; }
        .morandi-theme .bg-pink-100 { background-color: #ECDFDE; }
        .morandi-theme .text-pink-700,
        .morandi-theme .text-pink-800 { color: #875C5B; }
        .morandi-theme .border-pink-200,
        .morandi-theme .border-pink-300,
        .morandi-theme .border-pink-400 { border-color: #C09D9B; }

        /* 莫蘭迪磚紅 / 遲到與警示色系 (Rose / Orange -> #976666 / #C09D9B) */
        .morandi-theme .bg-rose-50,
        .morandi-theme .bg-rose-50\\/50,
        .morandi-theme .bg-rose-50\\/70 { background-color: #F5ECEC; }
        .morandi-theme .bg-rose-100 { background-color: #EAD8D8; }
        .morandi-theme .bg-rose-500,
        .morandi-theme .bg-rose-600 { background-color: #976666; }
        .morandi-theme .text-rose-500,
        .morandi-theme .text-rose-600,
        .morandi-theme .text-rose-700,
        .morandi-theme .text-rose-800 { color: #8A5B5B; }
        .morandi-theme .border-rose-100,
        .morandi-theme .border-rose-200,
        .morandi-theme .border-rose-300 { border-color: #C09D9B; }
        .morandi-theme .border-rose-500,
        .morandi-theme .border-rose-600 { border-color: #976666; }

        .morandi-theme .bg-orange-50,
        .morandi-theme .bg-orange-50\\/90 { background-color: #F4ECEA; }
        .morandi-theme .bg-orange-500 { background-color: #976666; }
        .morandi-theme .hover\\:bg-orange-600:hover { background-color: #805454; }
        .morandi-theme .text-orange-600,
        .morandi-theme .text-orange-800 { color: #855858; }
        .morandi-theme .border-orange-200,
        .morandi-theme .border-orange-300 { border-color: #C09D9B; }

        /* 莫蘭迪鼠尾草綠 / 成功與掃地色系 (Emerald / Teal -> #A9B7AA / #CCD2CC) */
        .morandi-theme .bg-emerald-50,
        .morandi-theme .bg-emerald-50\\/60,
        .morandi-theme .bg-emerald-50\\/70,
        .morandi-theme .bg-teal-50 { background-color: #EEF2EE; }
        .morandi-theme .bg-emerald-100 { background-color: #DCE3DC; }
        .morandi-theme .bg-emerald-500,
        .morandi-theme .bg-emerald-600 { background-color: #7E9280; }
        .morandi-theme .hover\\:bg-emerald-600:hover { background-color: #6B7E6D; }
        .morandi-theme .bg-teal-600 { background-color: #7A8B84; }
        .morandi-theme .text-emerald-600,
        .morandi-theme .text-emerald-700,
        .morandi-theme .text-emerald-800,
        .morandi-theme .text-emerald-900,
        .morandi-theme .text-teal-800,
        .morandi-theme .text-teal-900 { color: #4F6151; }
        .morandi-theme .border-emerald-100,
        .morandi-theme .border-emerald-200,
        .morandi-theme .border-teal-200 { border-color: #CCD2CC; }
        .morandi-theme .border-emerald-500,
        .morandi-theme .border-teal-500 { border-color: #A9B7AA; }

        /* 莫蘭迪燕麥米 / 聯絡簿與提醒色系 (Amber -> #DBD2C9 / #DBD4C6) */
        .morandi-theme .bg-amber-50,
        .morandi-theme .bg-amber-50\\/30 { background-color: #F4EFE8; }
        .morandi-theme .bg-amber-100 { background-color: #E7DFD5; }
        .morandi-theme .bg-amber-500 { background-color: #A8947E; }
        .morandi-theme .text-amber-600,
        .morandi-theme .text-amber-700,
        .morandi-theme .text-amber-800,
        .morandi-theme .text-amber-900 { color: #6B5C4D; }
        .morandi-theme .border-amber-200,
        .morandi-theme .border-amber-300,
        .morandi-theme .border-amber-400 { border-color: #C7B9A9; }

        /* 莫蘭迪薰衣草灰 / 請假與排斥色系 (Violet / Purple -> #93939B) */
        .morandi-theme .bg-violet-50,
        .morandi-theme .bg-purple-50 { background-color: #EFEFF2; }
        .morandi-theme .bg-purple-600 { background-color: #93939B; }
        .morandi-theme .text-violet-600,
        .morandi-theme .text-purple-700,
        .morandi-theme .text-purple-800 { color: #666670; }
        .morandi-theme .border-purple-200,
        .morandi-theme .border-purple-600 { border-color: #93939B; }

        /* 漸層按鈕柔和化 */
        .morandi-theme .from-indigo-600.to-sky-600,
        .morandi-theme .from-indigo-600.to-sky-500 {
          background-image: linear-gradient(to right, #7A848D, #93939B);
        }

        @media print {
          @page { size: A4 ${printMode === 'seating' ? 'landscape' : 'portrait'}; margin: 8mm; }
          body { background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .morandi-theme .print-page { background-color: #fff !important; }
          .no-print { display: none !important; }
          .print-page { box-shadow: none !important; border: none !important; margin: 0 !important; padding: 0 !important; max-width: 100% !important; width: 100% !important; }
          .print-avoid-break { break-inside: avoid; page-break-inside: avoid; }
        }
      `}</style>

      {toastMsg && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] bg-slate-900 text-white px-5 py-2.5 rounded-2xl shadow-2xl font-bold text-sm no-print">
          {toastMsg}
        </div>
      )}

      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[95] flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold text-slate-700 whitespace-pre-line pt-1">{confirmModal.msg}</p>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmModal({ isOpen: false, msg: '', onConfirm: null })} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm">取消</button>
              <button onClick={() => { const fn = confirmModal.onConfirm; setConfirmModal({ isOpen: false, msg: '', onConfirm: null }); if (fn) fn(); }} className="px-5 py-2 rounded-xl bg-indigo-600 text-white font-black text-sm">確定</button>
            </div>
          </div>
        </div>
      )}

      {promptModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[95] flex items-center justify-center p-4 no-print">
          <form onSubmit={(e) => { e.preventDefault(); const fn = promptModal.onConfirm; const val = promptModal.value; setPromptModal({ isOpen: false, title: '', value: '', placeholder: '', onConfirm: null }); if (fn) fn(val); }} className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4">
            <h3 className="text-base font-black text-slate-800">{promptModal.title}</h3>
            <input type="text" autoFocus value={promptModal.value} placeholder={promptModal.placeholder} onChange={e => setPromptModal(p => ({ ...p, value: e.target.value }))} className="w-full border-2 border-slate-200 rounded-xl p-2.5 text-sm font-bold outline-none focus:border-indigo-500" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPromptModal({ isOpen: false, title: '', value: '', placeholder: '', onConfirm: null })} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm">取消</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 text-white font-black text-sm">確定</button>
            </div>
          </form>
        </div>
      )}

      {showLoginModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[90] flex items-center justify-center p-4 no-print">
          <form onSubmit={handleLoginSubmit} className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center"><Lock className="w-5 h-5" /></div>
                <div>
                  <h3 className="text-lg font-black text-slate-800">導師後台登入</h3>
                  <p className="text-[11px] font-bold text-slate-400">選擇班級並輸入您設定的密碼</p>
                </div>
              </div>
              <button type="button" onClick={() => { setShowLoginModal(false); setLoginError(''); }} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-3 text-sm">
              <label className="block">
                <span className="font-bold text-slate-600">選擇班級</span>
                <select value={loginClass} onChange={e => setLoginClass(e.target.value)} className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2.5 font-black text-indigo-700 bg-indigo-50/40 outline-none focus:border-indigo-500">
                  {classes.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="font-bold text-slate-600">登入密碼</span>
                <input type="password" autoFocus required value={loginPassword} onChange={e => setLoginPassword(e.target.value)} placeholder="請輸入您的班級密碼" className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2.5 font-bold outline-none focus:border-indigo-500" />
              </label>
              {loginError && <p className="text-xs font-bold text-rose-600 bg-rose-50 p-2.5 rounded-xl">{loginError}</p>}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => { setShowLoginModal(false); setLoginError(''); }} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm">取消</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm">登入後台</button>
            </div>
          </form>
        </div>
      )}

      {showChangeCredsModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[90] flex items-center justify-center p-4 no-print">
          <form onSubmit={handleSaveNewCreds} className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-800 flex items-center gap-2"><KeyRound className="w-5 h-5 text-indigo-600" /> 修改【{currentClass}】密碼</h3>
              <button type="button" onClick={() => setShowChangeCredsModal(false)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-3 text-sm">
              <label className="block"><span className="font-bold text-slate-600">新密碼</span>
                <input type="password" autoFocus required value={newPasswordInput} onChange={e => setNewPasswordInput(e.target.value)} placeholder="輸入新密碼" className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2.5 font-bold outline-none focus:border-indigo-500" />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowChangeCredsModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm">取消</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 text-white font-black text-sm">儲存變更</button>
            </div>
          </form>
        </div>
      )}

      {showClassManagerModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[90] flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-800 flex items-center gap-2"><Settings className="w-5 h-5 text-indigo-600" /> 班級清單管理</h3>
              <button onClick={() => setShowClassManagerModal(false)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <p className="text-xs font-bold text-slate-500">可在此新增或刪除不需要的舊班級，刪除後系統將不再自動帶出該班級。</p>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {classes.map(cls => (
                <div key={cls} className={`flex items-center justify-between p-3 rounded-2xl border-2 ${currentClass === cls ? 'border-indigo-400 bg-indigo-50/50' : 'border-slate-200 bg-slate-50/60'}`}>
                  <div className="flex items-center gap-2">
                    <span className="font-black text-sm text-slate-800">{cls}</span>
                    {currentClass === cls && <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black">目前檢視</span>}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {currentClass !== cls && (
                      <button onClick={() => { setCurrentClass(cls); setShowClassManagerModal(false); }} className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-black text-slate-700 hover:bg-indigo-50">切換</button>
                    )}
                    <button
                      onClick={() => handleDeleteClass(cls)}
                      disabled={classes.length <= 1}
                      title="刪除此班級"
                      className={`p-1.5 rounded-lg border transition ${classes.length <= 1 ? 'opacity-30 cursor-not-allowed border-slate-200 text-slate-400' : 'bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-500 hover:text-white'}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-between items-center pt-2 border-t border-slate-100">
              <button onClick={handleAddClass} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs flex items-center gap-1">
                <Plus className="w-4 h-4" /> 新增班級
              </button>
              <button onClick={() => setShowClassManagerModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs">完成</button>
            </div>
          </div>
        </div>
      )}

      {showDbModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[90] flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-800 flex items-center gap-2"><Database className="w-5 h-5 text-indigo-600" /> 雲端資料庫診斷 (recordthings-a8ea0)</h3>
              <button onClick={() => setShowDbModal(false)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="text-xs font-bold text-slate-600 bg-slate-50 p-3 rounded-xl space-y-1">
              <div>目前使用路徑：<span className="text-indigo-700 font-black">{activeDbSource.label}</span></div>
              {rawDocSummary.metaKeys.length > 0 && (
                <div className="text-[11px] text-slate-500">meta 欄位：{rawDocSummary.metaKeys.join(', ')}</div>
              )}
              {rawDocSummary.classKeys.length > 0 && (
                <div className="text-[11px] text-slate-500">【{currentClass}】雲端欄位：{rawDocSummary.classKeys.join(' ｜ ')}</div>
              )}
            </div>
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {dbScanResults.map((r, i) => {
                const isCurrent = r.mode === activeDbSource.mode && r.appId === activeDbSource.appId;
                return (
                  <div key={i} className={`p-3 rounded-2xl border-2 flex items-center justify-between gap-2 ${isCurrent ? 'border-indigo-500 bg-indigo-50/50' : 'border-slate-200'}`}>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-800 truncate">{r.label}</div>
                      {r.error ? (
                        <div className="text-[11px] font-bold text-rose-500 truncate">⚠️ {r.error}</div>
                      ) : (
                        <div className="text-[11px] font-bold text-slate-500">
                          找到 {r.classDocs.length} 個班級（{r.totalStudents} 位學生、{r.totalCounsel || 0} 筆輔導）
                          {r.classDocs.length > 0 && `：${r.classDocs.map(c => `${c.name}(${c.stuCount}人/${c.counselCount || 0}輔導)`).join('、')}`}
                        </div>
                      )}
                    </div>
                    <button onClick={() => {
                      setActiveDbSource({ label: r.label, mode: r.mode, appId: r.appId });
                      if (r.classDocs.length > 0) {
                        const names = r.classDocs.map(c => c.name);
                        setClasses(prev => Array.from(new Set([...names, ...prev])));
                        setCurrentClass(names[0]);
                      }
                      setShowDbModal(false);
                      showToast(`✅ 已切換至 ${r.label}`);
                    }} className={`px-3 py-1.5 rounded-xl text-xs font-black shrink-0 ${isCurrent ? 'bg-indigo-600 text-white' : 'bg-slate-100 hover:bg-indigo-100 text-slate-700'}`}>
                      {isCurrent ? '使用中' : '切換'}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <input type="text" value={customAppIdInput} onChange={e => setCustomAppIdInput(e.target.value)} placeholder="手動輸入 Firebase artifacts 資料夾名稱..." className="flex-1 border-2 border-slate-200 rounded-xl px-3 py-2 text-xs font-bold outline-none focus:border-indigo-500" />
              <button onClick={() => {
                const v = customAppIdInput.trim();
                if (!v) return;
                setActiveDbSource({ label: `artifacts/${v}`, mode: 'artifacts', appId: v });
                setCustomAppIdInput('');
                setShowDbModal(false);
                showToast(`✅ 已切換至 artifacts/${v}`);
              }} className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-black text-xs">手動連線</button>
            </div>
            <div className="flex justify-between items-center pt-1">
              <button onClick={scanCloudSources} className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1">
                <RefreshCw className={`w-3.5 h-3.5 ${isScanningDb ? 'animate-spin' : ''}`} /> 重新掃描雲端
              </button>
              <button onClick={() => setShowDbModal(false)} className="px-4 py-2 rounded-xl bg-slate-800 text-white font-bold text-xs">關閉</button>
            </div>
          </div>
        </div>
      )}

      {/* 頂部導覽列 */}
      <header className="bg-[#FAF8F5]/95 backdrop-blur border-b border-[#DBD2C9] sticky top-0 z-40 no-print shadow-sm w-full">
        <div className="w-full px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 bg-gradient-to-br from-[#7A848D] to-[#93939B] rounded-xl flex items-center justify-center shadow-sm">
              <Briefcase className="w-5 h-5 text-white" />
            </div>
            <span className="font-black text-base text-[#4A5056] hidden xl:block">導師班務系統</span>
            <div className="flex items-center gap-1 bg-[#EFECE6] border border-[#DBD2C9] rounded-xl px-2 py-1">
              <select value={currentClass} onChange={e => setCurrentClass(e.target.value)} className="bg-transparent font-black text-[#5B656E] text-sm outline-none cursor-pointer">
                {classes.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              {isAdmin && (
                <>
                  <button onClick={handleAddClass} title="新增班級" className="p-1 rounded-lg bg-[#7A848D] text-white hover:bg-[#67717A] transition">
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => setShowClassManagerModal(true)} title="管理／刪除班級" className="p-1 rounded-lg bg-[#FAF9F6] border border-[#DBD2C9] text-[#7A848D] hover:bg-[#F5ECEC] hover:text-[#976666] hover:border-[#C09D9B] transition">
                    <Settings className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          <nav className="flex items-center gap-1 overflow-x-auto py-1">
            {[
              { id: 'attendance', icon: Clock, label: '早自習點名', public: true },
              { id: 'attendanceReport', icon: BarChart3, label: '出缺勤統計', public: false },
              { id: 'seating', icon: Grid, label: '座位安排', public: false },
              { id: 'roles', icon: Briefcase, label: '職務與掃地', public: false },
              { id: 'students', icon: Users, label: '學生通訊錄', public: false },
              { id: 'counseling', icon: ClipboardList, label: '輔導紀錄', public: false },
              { id: 'print', icon: Printer, label: '列印中心', public: false }
            ].filter(t => t.public || isAdmin).map(tab => {
              const TabIcon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-2 rounded-xl font-bold text-sm flex items-center gap-1.5 whitespace-nowrap transition ${
                    activeTab === tab.id ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-600 hover:bg-slate-100 hover:text-indigo-600'
                  }`}
                >
                  <TabIcon className="w-4 h-4" /> {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setShowDbModal(true)}
              title="查看與切換雲端舊資料路徑"
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-indigo-50 border border-slate-200 text-xs font-bold text-slate-600 transition"
            >
              <span className={`w-2 h-2 rounded-full ${isScanningDb || saveStatus === 'saving' ? 'bg-amber-400 animate-pulse' : dbStatus === 'connected' ? 'bg-emerald-500' : 'bg-rose-400'}`}></span>
              {isScanningDb ? '掃描舊資料...' : saveStatus === 'saving' ? '儲存中...' : dbStatus === 'connected' ? '雲端已連線' : '本機模式'}
            </button>

            {!isAdmin ? (
              <button
                onClick={() => { setLoginClass(currentClass); setLoginError(''); setShowLoginModal(true); }}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-md transition"
              >
                <Lock className="w-4 h-4" /> 導師登入後台
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => { setNewPasswordInput(''); setShowChangeCredsModal(true); }}
                  title="修改導師後台密碼"
                  className="p-2 rounded-xl bg-slate-100 hover:bg-indigo-100 text-slate-600 hover:text-indigo-700 transition"
                >
                  <KeyRound className="w-4 h-4" />
                </button>
                <button
                  onClick={handleLogoutAdmin}
                  className="px-3 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-black text-xs flex items-center gap-1.5 transition"
                >
                  <Unlock className="w-3.5 h-3.5" /> 鎖定回早自習
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="w-full px-4 sm:px-6 py-5">
        {/* ================= 1. 早自習點名 ================= */}
        {activeTab === 'attendance' && (
          <AttendanceBoard
            students={sortedStudents}
            seats={activeAttendanceSeating.seats}
            blockedSeats={activeAttendanceSeating.blockedSeats}
            gridCols={activeAttendanceSeating.gridCols}
            seatingSourceLabel={activeAttendanceSeating.label}
            attendanceData={attendanceData}
            onUpdateAttendance={setAttendanceData}
            classTitle={currentClass}
            showToast={showToast}
            openConfirm={openConfirm}
            verifyPassword={verifyCurrentPassword}
          />
        )}

        {/* ================= 1B. 後台出缺勤統計整理 ================= */}
        {activeTab === 'attendanceReport' && isAdmin && (
          <AttendanceAdminReport
            students={sortedStudents}
            attendanceData={attendanceData}
            onUpdateAttendance={setAttendanceData}
            classTitle={currentClass}
            showToast={showToast}
            openConfirm={openConfirm}
          />
        )}

        {/* ================= 2. 座位安排 ================= */}
        {activeTab === 'seating' && (
          <div className="flex flex-col lg:flex-row gap-6">
            <div className="w-full lg:w-72 bg-white rounded-3xl shadow-sm border border-slate-200/80 p-5 flex flex-col gap-4 shrink-0">
              <h3 className="font-black text-base text-slate-800 flex items-center gap-2"><Grid className="w-5 h-5 text-indigo-500" /> 班級名單分流</h3>
              <div className="space-y-4 max-h-[420px] overflow-y-auto pr-1">
                <div>
                  <h4 className="text-xs font-black text-rose-500 mb-2">🔴 尚未入座 ({sortedStudents.filter(s => !seats.includes(s.number)).length})</h4>
                  <div className="grid grid-cols-2 gap-1.5">
                    {sortedStudents.filter(s => !seats.includes(s.number)).map(s => {
                      const isSel = selectedStudentNum === s.number;
                      const isAvoid = seatToolMode === 'enemy' && selectedStudentNum !== null && ensureArray(enemies[String(selectedStudentNum)]).includes(s.number);
                      return (
                        <button key={s.id} onClick={() => {
                          if (seatToolMode === 'enemy') {
                            if (selectedStudentNum === null) setSelectedStudentNum(s.number);
                            else if (selectedStudentNum === s.number) setSelectedStudentNum(null);
                            else toggleEnemyPair(selectedStudentNum, s.number);
                          } else {
                            setSeatToolMode('assign');
                            setSelectedStudentNum(isSel ? null : s.number);
                            setSelectedSeatIdx(null);
                          }
                        }} className={`p-2 rounded-xl text-xs font-black border-2 text-left truncate transition ${
                          seatToolMode === 'enemy' && isSel ? 'bg-indigo-600 text-white border-indigo-600' :
                          isAvoid ? 'bg-rose-500 text-white border-rose-500' :
                          isSel ? 'bg-indigo-600 text-white border-indigo-600' :
                          'bg-rose-50/50 border-rose-200 text-rose-800 hover:border-rose-400'
                        }`}>
                          {s.number} {s.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <h4 className="text-xs font-black text-emerald-600 mb-2">🟢 已在座位上 ({sortedStudents.filter(s => seats.includes(s.number)).length})</h4>
                  <div className="grid grid-cols-2 gap-1.5">
                    {sortedStudents.filter(s => seats.includes(s.number)).map(s => {
                      const isSel = seatToolMode === 'enemy' && selectedStudentNum === s.number;
                      const isAvoid = seatToolMode === 'enemy' && selectedStudentNum !== null && ensureArray(enemies[String(selectedStudentNum)]).includes(s.number);
                      return (
                        <button key={s.id} onClick={() => {
                          if (seatToolMode === 'enemy') {
                            if (selectedStudentNum === null) setSelectedStudentNum(s.number);
                            else if (selectedStudentNum === s.number) setSelectedStudentNum(null);
                            else toggleEnemyPair(selectedStudentNum, s.number);
                          } else {
                            setSelectedSeatIdx(seats.indexOf(s.number));
                            setSelectedStudentNum(null);
                          }
                        }} className={`p-2 rounded-xl text-xs font-black border-2 text-left truncate transition ${
                          isSel ? 'bg-indigo-600 text-white border-indigo-600' :
                          isAvoid ? 'bg-rose-500 text-white border-rose-500' :
                          'bg-emerald-50/60 border-emerald-200 text-emerald-800 hover:border-emerald-400'
                        }`}>
                          {s.number} {s.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={runSeatByNumber} className="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-xs">依座號排位</button>
                  <button onClick={runBoyGirlSeats} className="py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-black text-xs">男女梅花座</button>
                </div>
                <button onClick={runAIShuffle} className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-700 hover:to-sky-700 text-white font-black text-sm flex items-center justify-center gap-1.5 shadow-md">
                  <RefreshCw className="w-4 h-4" /> AI 智慧大風吹
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-5 min-w-0">
              <div className="bg-white rounded-3xl shadow-sm border border-slate-200/80 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => { setSeatToolMode('assign'); setSelectedStudentNum(null); }} className={`px-3 py-1.5 rounded-xl text-xs font-black border ${seatToolMode === 'assign' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-600 border-slate-200'}`}>👆 一般排座</button>
                    <button onClick={() => { setSeatToolMode(m => m === 'block' ? 'assign' : 'block'); setSelectedStudentNum(null); }} className={`px-3 py-1.5 rounded-xl text-xs font-black border ${seatToolMode === 'block' ? 'bg-rose-600 text-white border-rose-600' : 'bg-rose-50 text-rose-600 border-rose-200'}`}>🚫 限制座位/走道</button>
                    <button onClick={() => { setSeatToolMode(m => m === 'lock' ? 'assign' : 'lock'); setSelectedStudentNum(null); }} className={`px-3 py-1.5 rounded-xl text-xs font-black border ${seatToolMode === 'lock' ? 'bg-amber-500 text-white border-amber-500' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>🔒 釘子戶鎖定</button>
                    <button onClick={() => { setSeatToolMode(m => m === 'enemy' ? 'assign' : 'enemy'); setSelectedStudentNum(null); }} className={`px-3 py-1.5 rounded-xl text-xs font-black border ${seatToolMode === 'enemy' ? 'bg-purple-600 text-white border-purple-600' : 'bg-purple-50 text-purple-700 border-purple-200'}`}>⚡ 九宮格排斥設定</button>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => openPrompt('儲存歷史座位表名稱：', `${new Date().toLocaleDateString('zh-TW')} 座位表`, (name) => {
                      if (!name.trim()) return;
                      setSavedSeatLayouts(prev => [{ id: String(Date.now()), name: name.trim(), seats: [...seats], layout: { ...layout } }, ...prev]);
                      showToast('✅ 已封存座位表');
                    })} className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-black text-xs flex items-center gap-1"><Save className="w-3.5 h-3.5" /> 儲存快照</button>
                    <button onClick={() => openConfirm('確定清空所有座位嗎？', () => { setSeats(Array(layout.gridRows * layout.gridCols).fill(null)); setLockedSeats([]); })} className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 font-black text-xs">清空座位</button>
                  </div>
                </div>

                {seatToolMode === 'enemy' && (
                  <div className="mb-4 p-3 rounded-2xl bg-purple-50 border border-purple-200 text-xs font-bold text-purple-800">
                    ⚡ 排斥設定模式：先點選一位主角（變藍），再點選要避開九宮格的對象（變紅）。設定後按「AI 智慧大風吹」即自動避開。
                  </div>
                )}

                <div className="flex flex-col items-center overflow-x-auto pb-2">
                  <div className="bg-slate-800 text-white px-12 py-1.5 rounded-b-2xl font-black tracking-[0.4em] text-sm mb-5 border-t-4 border-sky-400">黑板 / 講台</div>
                  <div className="grid gap-2.5 w-full min-w-[540px]" style={{ gridTemplateColumns: `repeat(${layout.gridCols}, minmax(0, 1fr))` }}>
                    {Array.from({ length: layout.gridRows * layout.gridCols }).map((_, idx) => {
                      const num = seats[idx];
                      const stu = num !== null ? students.find(s => Number(s.number) === Number(num)) : null;
                      const isBlocked = layout.blockedSeats?.includes(idx);
                      const isLocked = lockedSeats.includes(idx);
                      const isSel = selectedSeatIdx === idx;
                      const isEnemyMain = seatToolMode === 'enemy' && stu && selectedStudentNum === stu.number;
                      const isEnemyTarget = seatToolMode === 'enemy' && stu && selectedStudentNum !== null && ensureArray(enemies[String(selectedStudentNum)]).includes(stu.number);

                      return (
                        <div key={idx} onClick={() => handleSeatGridClick(idx)} className={`relative h-20 rounded-2xl border-2 flex flex-col items-center justify-center cursor-pointer transition select-none ${
                          isBlocked ? 'bg-slate-200/70 border-slate-300 text-slate-400' :
                          isEnemyMain ? 'bg-indigo-600 border-indigo-700 text-white scale-105' :
                          isEnemyTarget ? 'bg-rose-500 border-rose-600 text-white' :
                          isSel ? 'bg-indigo-50 border-indigo-500 ring-4 ring-indigo-500/20' :
                          stu ? (stu.gender === '男' ? 'bg-sky-50/50 border-sky-300' : 'bg-pink-50/50 border-pink-300') :
                          'bg-white border-dashed border-slate-300 hover:border-indigo-400'
                        } ${isLocked ? 'ring-2 ring-amber-400 border-amber-400' : ''}`}>
                          {isLocked && <span className="absolute -top-2 -right-2 w-5 h-5 bg-amber-100 border border-amber-300 rounded-full flex items-center justify-center text-[10px]">🔒</span>}
                          {isBlocked ? <span className="text-xs font-black">走道</span> : stu ? (
                            <>
                              <span className={`text-base font-black ${isEnemyMain || isEnemyTarget ? 'text-white' : stu.gender === '男' ? 'text-sky-700' : 'text-pink-700'}`}>{stu.number}</span>
                              <span className={`text-xs font-bold truncate max-w-full px-1 ${isEnemyMain || isEnemyTarget ? 'text-white/90' : 'text-slate-700'}`}>{stu.name}</span>
                            </>
                          ) : <span className="text-slate-300 text-xs font-bold">空位</span>}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap justify-center gap-2">
                  {[{ r: 5, c: 6 }, { r: 6, c: 5 }, { r: 6, c: 6 }, { r: 7, c: 5 }].map(o => (
                    <button key={`${o.r}x${o.c}`} onClick={() => handleResizeGrid(o.r, o.c)} className={`px-3 py-1.5 rounded-xl text-xs font-black border ${layout.gridRows === o.r && layout.gridCols === o.c ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-600 border-slate-200'}`}>
                      {o.r} × {o.c}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-200/80">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h4 className="font-black text-sm text-slate-700">📌 歷史座位表紀錄（可指定為早自習點名用座位）</h4>
                  {attendanceSeatLayoutId && (
                    <button onClick={() => { setAttendanceSeatLayoutId(null); showToast('✅ 早自習已改回自動抓「最新座位表」'); }} className="text-xs font-black text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-lg hover:bg-indigo-100">
                      改回使用最新座位表
                    </button>
                  )}
                </div>
                <div className="flex gap-3 overflow-x-auto pb-1">
                  {savedSeatLayouts.length === 0 && <span className="text-xs font-bold text-slate-400">尚無封存紀錄</span>}
                  {savedSeatLayouts.map(item => {
                    const isPinned = attendanceSeatLayoutId === item.id;
                    return (
                      <div key={item.id} className={`p-3 rounded-2xl min-w-[210px] flex flex-col gap-2 shrink-0 border-2 ${isPinned ? 'bg-indigo-50/70 border-indigo-400' : 'bg-slate-50 border-slate-200'}`}>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-black text-xs text-slate-800 truncate">{item.name}</span>
                          {isPinned && <span className="text-[10px] font-black bg-indigo-600 text-white px-1.5 py-0.5 rounded-md shrink-0">點名中</span>}
                        </div>
                        <div className="flex gap-1.5">
                          <button onClick={() => {
                            setAttendanceSeatLayoutId(isPinned ? null : item.id);
                            showToast(isPinned ? '✅ 已取消指定，改回最新座位表' : `📌 已指定【${item.name}】為早自習點名座位表`);
                          }} className={`flex-1 text-xs font-black py-1 rounded-lg border flex items-center justify-center gap-1 ${isPinned ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white border-indigo-200 text-indigo-700 hover:bg-indigo-50'}`}>
                            <Pin className="w-3 h-3" /> {isPinned ? '已指定' : '設為點名用'}
                          </button>
                          <button onClick={() => openConfirm(`載入【${item.name}】？`, () => { setLayout(item.layout); setSeats(item.seats); setLockedSeats([]); showToast('✅ 已還原座位表'); })} className="px-2.5 bg-white border border-slate-300 text-xs font-black py-1 rounded-lg hover:bg-indigo-50">還原</button>
                          <button onClick={() => { if (isPinned) setAttendanceSeatLayoutId(null); setSavedSeatLayouts(prev => prev.filter(x => x.id !== item.id)); }} className="px-2 bg-rose-50 text-rose-500 rounded-lg border border-rose-200"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= 3. 職務與掃地 ================= */}
        {activeTab === 'roles' && (
          <div className="space-y-4">
            <div className="bg-white p-4 rounded-3xl shadow-sm border border-slate-200/80 grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="bg-rose-50/70 p-3 rounded-2xl border border-rose-100">
                <h4 className="font-black text-rose-600 text-xs mb-2">🔴 尚未安排 ({sortedStudents.filter(s => !currentTabAssignedSet.has(String(s.number))).length} 人)</h4>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {sortedStudents.filter(s => !currentTabAssignedSet.has(String(s.number))).map(s => (
                    <button key={s.id} onClick={() => setSelectedRoleStudent(selectedRoleStudent === s.number ? null : s.number)} className={`px-2.5 py-1 rounded-lg text-xs font-black border-2 transition ${selectedRoleStudent === s.number ? 'bg-indigo-600 text-white border-indigo-600 scale-105' : 'bg-white text-rose-700 border-rose-200 hover:border-rose-400'}`}>
                      {s.number} {s.name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="bg-emerald-50/70 p-3 rounded-2xl border border-emerald-100">
                <h4 className="font-black text-emerald-700 text-xs mb-2">🟢 已安排 ({sortedStudents.filter(s => currentTabAssignedSet.has(String(s.number))).length} 人)</h4>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {sortedStudents.filter(s => currentTabAssignedSet.has(String(s.number))).map(s => (
                    <button key={s.id} onClick={() => setSelectedRoleStudent(selectedRoleStudent === s.number ? null : s.number)} className={`px-2.5 py-1 rounded-lg text-xs font-black border-2 transition ${selectedRoleStudent === s.number ? 'bg-indigo-600 text-white border-indigo-600 scale-105' : 'bg-white text-emerald-700 border-emerald-200 hover:border-emerald-400'}`}>
                      {s.number} {s.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-3xl shadow-sm border border-slate-200/80 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div className="inline-flex bg-slate-100 p-1 rounded-2xl">
                  <button onClick={() => setRoleSubTab('cadre')} className={`px-4 py-2 rounded-xl font-black text-sm ${roleSubTab === 'cadre' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}>班級幹部</button>
                  <button onClick={() => setRoleSubTab('rep')} className={`px-4 py-2 rounded-xl font-black text-sm ${roleSubTab === 'rep' ? 'bg-white text-amber-600 shadow-sm' : 'text-slate-500'}`}>各科小老師</button>
                  <button onClick={() => setRoleSubTab('sweep')} className={`px-4 py-2 rounded-xl font-black text-sm ${roleSubTab === 'sweep' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500'}`}>掃地工作</button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {roleSubTab === 'cadre' && <button onClick={() => handleAddRoleItem('幹部')} className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white font-black text-xs">+ 新增幹部</button>}
                  {roleSubTab === 'rep' && <button onClick={() => handleAddRoleItem('小老師')} className="px-3.5 py-2 rounded-xl bg-amber-500 text-white font-black text-xs">+ 新增小老師</button>}
                  {roleSubTab === 'sweep' && (
                    <>
                      <button onClick={() => handleAddRoleItem('內掃')} className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white font-black text-xs">+ 新增內掃</button>
                      <button onClick={() => handleAddRoleItem('外掃')} className="px-3.5 py-2 rounded-xl bg-teal-600 text-white font-black text-xs">+ 新增外掃</button>
                    </>
                  )}
                  <button onClick={() => {
                    const rows = [
                      ...roles.map(r => [r.type, r.name, ensureArray(r.assignees).map(n => { const s = students.find(x => String(x.number) === String(n)); return s ? `${s.number}號${s.name}` : n; }).join('、')]),
                      ...sweeps.map(s => [`掃地(${s.type})`, s.name, ensureArray(s.assignees).map(n => { const st = students.find(x => String(x.number) === String(n)); return st ? `${st.number}號${st.name}` : n; }).join('、')])
                    ];
                    downloadCSV(`${currentClass}_職務與掃地.csv`, ['分類', '職位', '負責學生'], rows);
                    showToast('📥 已匯出職務表 CSV');
                  }} className="px-3.5 py-2 rounded-xl bg-slate-800 text-white font-black text-xs flex items-center gap-1"><Download className="w-3.5 h-3.5" /> 匯出 CSV</button>
                </div>
              </div>

              {roleSubTab !== 'sweep' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {roles.filter(r => r.type === (roleSubTab === 'cadre' ? '幹部' : '小老師')).map(role => (
                    <div key={role.id} onClick={() => handleAssignToRole(false, role.id)} className={`flex border-2 rounded-2xl overflow-hidden bg-white cursor-pointer transition ${selectedRoleStudent !== null ? 'border-indigo-300 hover:bg-indigo-50/40' : 'border-slate-200'}`}>
                      <div className="w-[38%] bg-slate-50 p-3 flex items-center justify-between border-r border-slate-200 font-black text-sm text-slate-700">
                        <span className="truncate">{role.name}</span>
                        <button onClick={(e) => { e.stopPropagation(); openConfirm(`刪除「${role.name}」？`, () => setRoles(p => p.filter(x => x.id !== role.id))); }} className="text-slate-300 hover:text-rose-500"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                      <div className="flex-1 p-2.5 flex flex-wrap items-center gap-1.5 min-h-[54px]">
                        {ensureArray(role.assignees).map((n, i) => {
                          const s = students.find(x => String(x.number) === String(n));
                          return (
                            <span key={i} className="inline-flex items-center bg-indigo-50 border border-indigo-200 text-indigo-800 font-bold text-xs rounded-lg px-2 py-1 gap-1">
                              {s ? `${s.number} ${s.name}` : n}
                              <button onClick={(e) => handleRemoveFromRole(e, false, role.id, n)} className="text-indigo-400 hover:text-rose-600"><X className="w-3 h-3" /></button>
                            </span>
                          );
                        })}
                        {ensureArray(role.assignees).length === 0 && <span className="text-xs text-slate-300 font-bold">點此指派</span>}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {['內掃', '外掃'].map(area => (
                    <div key={area}>
                      <h4 className={`font-black text-sm px-3.5 py-2 rounded-xl mb-3 ${area === '內掃' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-teal-50 text-teal-800 border border-teal-200'}`}>{area}區域</h4>
                      <div className="space-y-2.5">
                        {sweeps.filter(s => s.type === area).map(role => (
                          <div key={role.id} onClick={() => handleAssignToRole(true, role.id)} className={`flex border-2 rounded-2xl overflow-hidden bg-white cursor-pointer transition ${selectedRoleStudent !== null ? 'border-emerald-300 hover:bg-emerald-50/30' : 'border-slate-200'}`}>
                            <div className="w-[38%] bg-slate-50 p-3 flex items-center justify-between border-r border-slate-200 font-black text-sm text-slate-700">
                              <span className="truncate">{role.name}</span>
                              <button onClick={(e) => { e.stopPropagation(); openConfirm(`刪除「${role.name}」？`, () => setSweeps(p => p.filter(x => x.id !== role.id))); }} className="text-slate-300 hover:text-rose-500"><Trash2 className="w-3.5 h-3.5" /></button>
                            </div>
                            <div className="flex-1 p-2.5 flex flex-wrap items-center gap-1.5 min-h-[54px]">
                              {ensureArray(role.assignees).map((n, i) => {
                                const s = students.find(x => String(x.number) === String(n));
                                return (
                                  <span key={i} className="inline-flex items-center bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs rounded-lg px-2 py-1 gap-1">
                                    {s ? `${s.number} ${s.name}` : n}
                                    <button onClick={(e) => handleRemoveFromRole(e, true, role.id, n)} className="text-emerald-400 hover:text-rose-600"><X className="w-3 h-3" /></button>
                                  </span>
                                );
                              })}
                              {ensureArray(role.assignees).length === 0 && <span className="text-xs text-slate-300 font-bold">點此指派</span>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= 4. 學生通訊錄 ================= */}
        {activeTab === 'students' && (
          <div className="space-y-4">
            <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-200/80 flex flex-wrap justify-between items-center gap-3">
              <div>
                <h2 className="text-xl font-black text-slate-800">【{currentClass}】學生通訊錄（共 {sortedStudents.length} 人）</h2>
                <p className="text-xs font-bold text-slate-400 mt-0.5">本月 ({currentMonth}月) 壽星將自動標示 🎂 徽章</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {sortedStudents.length === 0 && (
                  <button onClick={() => { setStudents(SAMPLE_STUDENTS); showToast('✅ 已載入範例名單'); }} className="px-3.5 py-2 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 font-black text-xs">✨ 載入範例名單</button>
                )}
                <button onClick={() => setShowBatchImport(!showBatchImport)} className="px-3.5 py-2 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 font-black text-xs flex items-center gap-1"><Upload className="w-3.5 h-3.5" /> Excel 批次貼上</button>
                <button onClick={() => {
                  downloadCSV(`${currentClass}_通訊錄.csv`, ['座號', '姓名', '性別', '生日', '學生電話', '家長電話', '地址', '備註'],
                    sortedStudents.map(s => [s.number, s.name, s.gender, s.birthday, s.studentPhone, s.parentPhone, s.address, s.note]));
                  showToast('📥 已匯出通訊錄 CSV');
                }} className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 font-black text-xs flex items-center gap-1"><Download className="w-3.5 h-3.5" /> 匯出 CSV</button>
                <button onClick={() => setStudentModal({ isNew: true, number: '', name: '', gender: '女', birthday: '', studentPhone: '', parentPhone: '', address: '', note: '' })} className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-black text-xs flex items-center gap-1"><UserPlus className="w-3.5 h-3.5" /> 新增學生</button>
              </div>
            </div>

            {showBatchImport && (
              <div className="bg-white p-5 rounded-3xl border-2 border-sky-200 space-y-3">
                <p className="text-xs font-bold text-sky-800 bg-sky-50 p-3 rounded-xl">請從 Excel 複製貼上（欄位順序：座號、姓名、性別、生日、學生電話、家長電話、地址、備註；只需座號與姓名即可匯入）：</p>
                <textarea rows="4" value={batchText} onChange={e => setBatchText(e.target.value)} placeholder={"1\t林小晴\t女\t2012/12/08\t0912-111-001\t0922-111-001\t臺北市..."} className="w-full border-2 border-slate-200 rounded-xl p-3 text-xs font-bold outline-none focus:border-sky-400" />
                <div className="flex justify-end gap-2">
                  <button onClick={() => setShowBatchImport(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-xs">取消</button>
                  <button onClick={handleBatchImport} className="px-4 py-2 rounded-xl bg-sky-600 text-white font-black text-xs">解析並匯入</button>
                </div>
              </div>
            )}

            <div className="bg-white rounded-3xl shadow-sm border border-slate-200/80 overflow-x-auto">
              <table className="w-full text-sm text-left whitespace-nowrap">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-black text-slate-500">
                  <tr>
                    <th className="p-3.5 text-center">座號</th><th className="p-3.5">姓名</th><th className="p-3.5 text-center">性別</th>
                    <th className="p-3.5">生日</th><th className="p-3.5">學生電話</th><th className="p-3.5">家長電話</th>
                    <th className="p-3.5">地址</th><th className="p-3.5">備註</th><th className="p-3.5 text-center">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-bold text-slate-700">
                  {sortedStudents.map(s => (
                    <tr key={s.id} className="hover:bg-indigo-50/30">
                      <td className="p-3 text-center"><span className="px-2 py-1 rounded-lg bg-slate-100 font-black">{s.number}</span></td>
                      <td className="p-3 font-black text-slate-900">
                        {s.name}
                        {isBirthdayThisMonth(s.birthday) && <span className="ml-2 px-2 py-0.5 rounded-full text-[11px] bg-amber-100 text-amber-800">🎂 本月壽星</span>}
                      </td>
                      <td className="p-3 text-center"><span className={`px-2 py-0.5 rounded text-xs ${s.gender === '男' ? 'bg-sky-50 text-sky-700' : 'bg-pink-50 text-pink-700'}`}>{s.gender}</span></td>
                      <td className="p-3 text-slate-500">{s.birthday || '-'}</td>
                      <td className="p-3">{s.studentPhone || '-'}</td>
                      <td className="p-3 text-indigo-600">{s.parentPhone || '-'}</td>
                      <td className="p-3 max-w-[180px] truncate" title={s.address}>{s.address || '-'}</td>
                      <td className="p-3 text-slate-500">{s.note || '-'}</td>
                      <td className="p-3 text-center">
                        <div className="inline-flex gap-1">
                          <button onClick={() => setStudentModal({ ...s, isNew: false })} className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white"><Edit3 className="w-4 h-4" /></button>
                          <button onClick={() => openConfirm(`確定刪除 ${s.number}號 ${s.name}？`, () => {
                            setStudents(p => p.filter(x => x.id !== s.id));
                            setSeats(p => p.map(v => Number(v) === Number(s.number) ? null : v));
                          })} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {studentModal && (
              <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                <form onSubmit={handleSaveStudent} className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4">
                  <h3 className="text-lg font-black text-slate-800">{studentModal.isNew ? '新增學生' : '編輯學生資料'}</h3>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <label className="block"><span className="font-bold text-slate-500">座號 *</span><input type="number" required value={studentModal.number} onChange={e => setStudentModal({ ...studentModal, number: e.target.value })} className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2 font-bold" /></label>
                    <label className="block"><span className="font-bold text-slate-500">姓名 *</span><input type="text" required value={studentModal.name} onChange={e => setStudentModal({ ...studentModal, name: e.target.value })} className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2 font-bold" /></label>
                    <label className="block"><span className="font-bold text-slate-500">性別</span>
                      <select value={studentModal.gender} onChange={e => setStudentModal({ ...studentModal, gender: e.target.value })} className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2 font-bold">
                        <option value="女">女</option><option value="男">男</option>
                      </select>
                    </label>
                    <label className="block"><span className="font-bold text-slate-500">生日</span><input type="text" placeholder="2012/05/01" value={studentModal.birthday} onChange={e => setStudentModal({ ...studentModal, birthday: e.target.value })} className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2 font-bold" /></label>
                    <label className="block"><span className="font-bold text-slate-500">學生電話</span><input type="text" value={studentModal.studentPhone} onChange={e => setStudentModal({ ...studentModal, studentPhone: e.target.value })} className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2 font-bold" /></label>
                    <label className="block"><span className="font-bold text-slate-500">家長電話</span><input type="text" value={studentModal.parentPhone} onChange={e => setStudentModal({ ...studentModal, parentPhone: e.target.value })} className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2 font-bold" /></label>
                    <label className="block col-span-2"><span className="font-bold text-slate-500">地址</span><input type="text" value={studentModal.address} onChange={e => setStudentModal({ ...studentModal, address: e.target.value })} className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2 font-bold" /></label>
                    <label className="block col-span-2"><span className="font-bold text-slate-500">備註</span><input type="text" value={studentModal.note} onChange={e => setStudentModal({ ...studentModal, note: e.target.value })} className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2 font-bold" /></label>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button type="button" onClick={() => setStudentModal(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm">取消</button>
                    <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 text-white font-bold text-sm">儲存</button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* ================= 5. 輔導紀錄 ================= */}
        {activeTab === 'counseling' && (
          <div className="flex flex-col lg:flex-row gap-6">
            <div className="w-full lg:w-72 bg-white rounded-3xl shadow-sm border border-slate-200/80 p-4 flex flex-col gap-3 shrink-0">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-base text-slate-800 flex items-center gap-2">
                  <ClipboardList className="w-5 h-5 text-indigo-500" /> 選擇學生
                </h3>
                <span className="text-xs font-black text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-lg">
                  共 {counselingRecords.length} 筆
                </span>
              </div>

              <button
                onClick={() => { setCounselStudent(null); setEditingCounselId(null); }}
                className={`w-full p-2.5 rounded-2xl text-xs font-black border-2 text-left transition flex items-center justify-between ${
                  counselStudent === null ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm' : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-indigo-300'
                }`}
              >
                <span>📋 全班全部紀錄總覽</span>
                <span className={`px-1.5 py-0.5 rounded-md text-[11px] ${counselStudent === null ? 'bg-white/20 text-white' : 'bg-white text-indigo-600'}`}>
                  {counselingRecords.length}
                </span>
              </button>

              <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-1">
                {sortedStudents.map(s => {
                  const cnt = counselingRecords.filter(
                    r => String(r.studentNum) === String(s.number) || ensureArray(r.related).some(n => String(n) === String(s.number))
                  ).length;
                  const active = counselStudent === s.number;
                  return (
                    <button
                      key={s.id}
                      onClick={() => {
                        setCounselStudent(s.number);
                        setEditingCounselId(null);
                        setCounselForm(prev => ({ ...prev, studentNum: s.number }));
                      }}
                      className={`w-full px-3 py-2 rounded-xl text-xs font-black border-2 flex items-center justify-between transition ${
                        active ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300'
                      }`}
                    >
                      <span>{s.number}號 {s.name}</span>
                      {cnt > 0 && (
                        <span className={`px-1.5 py-0.5 rounded-md text-[11px] ${active ? 'bg-white/20 text-white' : 'bg-indigo-50 text-indigo-600'}`}>
                          {cnt}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 bg-white rounded-3xl shadow-sm border border-slate-200/80 p-5 space-y-5 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-lg font-black text-slate-800">
                    {counselStudent !== null
                      ? `📝 ${counselStudent}號 ${students.find(s => Number(s.number) === Number(counselStudent))?.name || ''} 輔導紀錄`
                      : `📋 【${currentClass}】全班輔導紀錄總覽`}
                  </h2>
                  <p className="text-xs font-bold text-slate-400">支援日常／正式 B表分類、關聯學生同步與未歸類快速歸位</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => handleExportCounselCSV(false)} className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-xs flex items-center gap-1">
                    <Download className="w-3.5 h-3.5" /> 匯出全紀錄
                  </button>
                  <button onClick={() => handleExportCounselCSV(true)} className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-black text-xs flex items-center gap-1">
                    <Download className="w-3.5 h-3.5" /> 僅匯出 B表
                  </button>
                </div>
              </div>

              {(counselStudent !== null || editingCounselId !== null) && (
                <form onSubmit={handleSaveCounsel} className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
                  <div className="flex flex-wrap gap-3 items-center justify-between">
                    <div className="flex flex-wrap gap-2 items-center">
                      <select
                        value={counselForm.studentNum ?? counselStudent ?? ''}
                        onChange={e => setCounselForm({ ...counselForm, studentNum: e.target.value ? Number(e.target.value) : null })}
                        className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-sm font-black text-indigo-700"
                      >
                        <option value="">-- 選擇主學生 --</option>
                        {sortedStudents.map(s => (
                          <option key={s.id} value={s.number}>{s.number}號 {s.name}</option>
                        ))}
                      </select>
                      <input type="date" value={counselForm.date} onChange={e => setCounselForm({ ...counselForm, date: e.target.value })} className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-sm font-bold" />
                      <div className="inline-flex bg-white p-1 rounded-xl border border-slate-200">
                        {['日常', 'B表'].map(t => (
                          <button key={t} type="button" onClick={() => setCounselForm({ ...counselForm, type: t })} className={`px-3 py-1 rounded-lg text-xs font-black ${counselForm.type === t ? 'bg-indigo-600 text-white' : 'text-slate-500'}`}>{t === 'B表' ? '📝 正式 B表' : '🍵 日常紀錄'}</button>
                        ))}
                      </div>
                    </div>
                    {editingCounselId && (
                      <button type="button" onClick={() => { setEditingCounselId(null); setCounselForm({ date: getTodayStr(), type: '日常', content: '', action: '', related: [], studentNum: null }); }} className="text-xs font-bold text-slate-500 hover:text-rose-600">取消編輯</button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <textarea rows="2" placeholder="事件摘要 / 輔導內容..." value={counselForm.content} onChange={e => setCounselForm({ ...counselForm, content: e.target.value })} className="bg-white border border-slate-200 rounded-xl p-2.5 text-sm font-bold outline-none focus:border-indigo-400" />
                    <textarea rows="2" placeholder="後續處理 / 追蹤..." value={counselForm.action} onChange={e => setCounselForm({ ...counselForm, action: e.target.value })} className="bg-white border border-slate-200 rounded-xl p-2.5 text-sm font-bold outline-none focus:border-indigo-400" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-500 mb-1">關聯學生（同步顯示於對方紀錄）：</div>
                    <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto bg-white p-2 rounded-xl border border-slate-200">
                      {sortedStudents.filter(s => s.number !== (counselForm.studentNum ?? counselStudent)).map(s => {
                        const on = counselForm.related.includes(s.number);
                        return (
                          <button key={s.id} type="button" onClick={() => setCounselForm(p => ({ ...p, related: on ? p.related.filter(n => n !== s.number) : [...p.related, s.number] }))} className={`px-2 py-0.5 rounded-lg text-xs font-bold border ${on ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-600 border-slate-200'}`}>
                            {s.number} {s.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <button type="submit" className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm">{editingCounselId ? '儲存修改' : '新增紀錄'}</button>
                </form>
              )}

              <div className="space-y-3">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <span className="font-black text-sm text-slate-700">{counselStudent !== null ? '歷程紀錄' : '點選左側學生可新增紀錄；以下為全班所有已存紀錄'}</span>
                  <div className="inline-flex bg-slate-100 p-1 rounded-xl">
                    {['全部', '日常', 'B表', '未歸類'].map(f => (
                      <button key={f} onClick={() => setCounselFilter(f)} className={`px-3 py-1 rounded-lg text-xs font-black ${counselFilter === f ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}>{f}</button>
                    ))}
                  </div>
                </div>
                {(() => {
                  const isUncategorized = (r) => !students.some(s => String(s.number) === String(r.studentNum));
                  const visibleRecords = counselingRecords
                    .filter(r => counselStudent === null
                      ? true
                      : String(r.studentNum) === String(counselStudent) || ensureArray(r.related).some(n => String(n) === String(counselStudent)))
                    .filter(r => {
                      if (counselFilter === '全部') return true;
                      if (counselFilter === '未歸類') return isUncategorized(r);
                      return r.type === counselFilter;
                    });

                  if (visibleRecords.length === 0) {
                    return <div className="text-center py-10 text-xs font-bold text-slate-400">目前尚無符合條件的輔導紀錄</div>;
                  }

                  return visibleRecords.map(rec => {
                    const mainStu = students.find(s => String(s.number) === String(rec.studentNum));
                    return (
                      <div key={rec.id} className={`p-4 rounded-2xl border ${!mainStu ? 'border-2 border-amber-300 bg-amber-50/30' : rec.type === 'B表' ? 'border-l-4 border-l-indigo-500 border-slate-200' : 'border-slate-200'}`}>
                        <div className="flex flex-wrap justify-between items-center gap-2 mb-1.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-black">
                            {mainStu ? (
                              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                {mainStu.number}號 {mainStu.name}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200">
                                  ⚠️ 未歸類 ({rec.studentNum ? String(rec.studentNum) : '無座號'})
                                </span>
                                <select
                                  defaultValue=""
                                  onChange={e => handleQuickAssignCounsel(rec.id, e.target.value)}
                                  className="bg-white border border-indigo-300 rounded-lg px-2 py-0.5 text-xs font-bold text-indigo-700 outline-none"
                                >
                                  <option value="">快速歸類給...</option>
                                  {sortedStudents.map(s => <option key={s.id} value={s.number}>{s.number}號 {s.name}</option>)}
                                </select>
                              </span>
                            )}
                            <span className={`px-2 py-0.5 rounded ${rec.type === 'B表' ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-600'}`}>{rec.type}</span>
                            <span className="text-slate-400">{rec.date}</span>
                          </div>
                          <div className="flex gap-1">
                            <button onClick={() => {
                              setEditingCounselId(rec.id);
                              setCounselForm({
                                date: rec.date,
                                type: rec.type,
                                content: rec.content,
                                action: rec.action,
                                related: ensureArray(rec.related),
                                studentNum: mainStu ? mainStu.number : null
                              });
                            }} title="編輯／修改所屬學生" className="p-1 text-slate-400 hover:text-indigo-600"><Edit3 className="w-4 h-4" /></button>
                            <button onClick={() => openConfirm('刪除此筆紀錄？', () => setCounselingRecords(p => p.filter(x => x.id !== rec.id)))} className="p-1 text-slate-400 hover:text-rose-500"><Trash2 className="w-4 h-4" /></button>
                          </div>
                        </div>
                        <p className="text-sm font-bold text-slate-800 whitespace-pre-wrap">{rec.content}</p>
                        {rec.action && <p className="text-xs font-bold text-slate-500 mt-1 bg-slate-50 p-2 rounded-lg">後續：{rec.action}</p>}
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          </div>
        )}

        {/* ================= 6. 列印中心 ================= */}
        {activeTab === 'print' && (
          <div className="space-y-5">
            <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-200/80 no-print space-y-4">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <div className="inline-flex flex-wrap bg-slate-100 p-1 rounded-2xl gap-1">
                  <button onClick={() => setPrintMode('seating')} className={`px-4 py-2 rounded-xl font-black text-xs sm:text-sm ${printMode === 'seating' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>座位表 (A4 橫式)</button>
                  <button onClick={() => setPrintMode('cadre')} className={`px-4 py-2 rounded-xl font-black text-xs sm:text-sm ${printMode === 'cadre' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>班級幹部 (A4 直式)</button>
                  <button onClick={() => setPrintMode('rep')} className={`px-4 py-2 rounded-xl font-black text-xs sm:text-sm ${printMode === 'rep' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>各科小老師 (A4 直式)</button>
                  <button onClick={() => setPrintMode('sweep')} className={`px-4 py-2 rounded-xl font-black text-xs sm:text-sm ${printMode === 'sweep' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>掃地工作 (A4 直式)</button>
                </div>
                <button onClick={() => window.print()} className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 text-white font-black text-sm flex items-center gap-2 shadow-md">
                  <Printer className="w-4 h-4" /> 立即列印
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-indigo-50/70 p-3.5 rounded-2xl border border-indigo-100 items-end">
                <div>
                  <label className="block text-xs font-black text-indigo-900 mb-1">自訂列印標題</label>
                  <input type="text" value={customPrintTitle} onChange={e => setCustomPrintTitle(e.target.value)} className="w-full bg-white border border-indigo-200 rounded-xl px-3 py-2 text-sm font-bold outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-black text-indigo-900 mb-1">製表日期</label>
                  <input type="text" value={printDate} onChange={e => setPrintDate(e.target.value)} className="w-full bg-white border border-indigo-200 rounded-xl px-3 py-2 text-sm font-bold outline-none" />
                </div>
                {printMode === 'seating' && (
                  <button onClick={() => setPrintTeacherView(v => !v)} className={`py-2 px-4 rounded-xl font-black text-xs border-2 ${printTeacherView ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-indigo-700 border-indigo-200'}`}>
                    {printTeacherView ? '👩‍🏫 老師講台視角（講台在下）' : '🧑‍🎓 學生視角（講台在上）'}
                  </button>
                )}
              </div>
            </div>

            <div className={`print-page mx-auto bg-white border border-slate-300 shadow-xl rounded-2xl p-6 sm:p-8 ${printMode === 'seating' ? 'w-full max-w-[297mm]' : 'w-full max-w-[210mm]'}`}>
              <div className="flex justify-between items-end border-b-[3px] border-slate-800 pb-2.5 mb-4">
                <div>
                  <h1 className="text-2xl font-black text-slate-900 tracking-widest">{customPrintTitle}</h1>
                  <h2 className="text-sm font-black text-slate-500 tracking-widest mt-0.5">
                    {printMode === 'seating' ? `班級座位表${printTeacherView ? '（老師講台視角）' : ''}` : printMode === 'cadre' ? '班級幹部名單' : printMode === 'rep' ? '各科小老師名單' : '掃地工作分配表'}
                  </h2>
                </div>
                <span className="text-xs font-bold text-slate-500">製表日期：{printDate}</span>
              </div>

              {printMode === 'seating' && (
                <div className={`flex flex-col items-center w-full ${printTeacherView ? 'rotate-180' : ''}`}>
                  <div className="mb-4">
                    <div className={`inline-block bg-slate-800 text-white px-14 py-1.5 rounded-b-2xl font-black tracking-[0.4em] text-sm border-t-4 border-indigo-500 ${printTeacherView ? 'rotate-180' : ''}`}>黑板 / 講台</div>
                  </div>
                  <div className="grid gap-2.5 w-full" style={{ gridTemplateColumns: `repeat(${layout.gridCols}, minmax(0, 1fr))` }}>
                    {Array.from({ length: layout.gridRows * layout.gridCols }).map((_, idx) => {
                      const num = seats[idx];
                      const stu = num !== null ? students.find(s => Number(s.number) === Number(num)) : null;
                      const isBlocked = layout.blockedSeats?.includes(idx);
                      return (
                        <div key={idx} className={`h-20 rounded-xl border-2 flex flex-col items-center justify-center ${printTeacherView ? 'rotate-180' : ''} ${isBlocked ? 'border-transparent' : stu ? (stu.gender === '男' ? 'border-sky-400 bg-sky-50/40' : 'border-pink-400 bg-pink-50/40') : 'border-dashed border-slate-300'}`}>
                          {!isBlocked && stu && (
                            <>
                              <span className={`text-base font-black ${stu.gender === '男' ? 'text-sky-800' : 'text-pink-800'}`}>{stu.number}</span>
                              <span className="text-sm font-black text-slate-900 mt-0.5">{stu.name}</span>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {printMode === 'cadre' && (
                <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                  {roles.filter(r => r.type === '幹部').map(r => <PrintableRoleCard key={r.id} role={r} students={students} />)}
                </div>
              )}

              {printMode === 'rep' && (
                <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                  {roles.filter(r => r.type === '小老師').map(r => <PrintableRoleCard key={r.id} role={r} students={students} />)}
                </div>
              )}

              {printMode === 'sweep' && (
                <div>
                  <div className="flex justify-center gap-10 mb-4 pb-3 border-b-2 border-dashed border-slate-200">
                    <div className="text-center">
                      <div className="text-emerald-700 font-black text-xs bg-emerald-50 border border-emerald-200 px-4 py-1 rounded-full mb-1">正衛生股長</div>
                      <div className="text-sm font-black text-slate-800">{formatLeader(mainHygiene)}</div>
                    </div>
                    <div className="w-px bg-slate-200"></div>
                    <div className="text-center">
                      <div className="text-emerald-700 font-black text-xs bg-emerald-50 border border-emerald-200 px-4 py-1 rounded-full mb-1">副衛生股長</div>
                      <div className="text-sm font-black text-slate-800">{formatLeader(viceHygiene)}</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-5">
                    <div>
                      <h3 className="text-sm font-black text-emerald-900 bg-emerald-50 border-b-2 border-emerald-500 py-1.5 text-center rounded-t-lg mb-2">內掃區域</h3>
                      {sweeps.filter(s => s.type === '內掃').map(s => <PrintableRoleCard key={s.id} role={s} students={students} />)}
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-teal-900 bg-teal-50 border-b-2 border-teal-500 py-1.5 text-center rounded-t-lg mb-2">外掃區域</h3>
                      {sweeps.filter(s => s.type === '外掃').map(s => <PrintableRoleCard key={s.id} role={s} students={students} />)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
