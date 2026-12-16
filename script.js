import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ============================================================================
// 1. ألوان التصنيفات، أنواع الإصابات، وإعدادات الكاميرا الأساسية
// ============================================================================

// تعريف تصنيفات الطوارئ (حرج، عاجل، عادي، متاح) مع اللون والوزن والرتبة في الأولوية
const CLASSIFICATIONS = {
  CRITICAL: { label: 'CRITICAL', colorHex: 0xef4444, css: '#ef4444', weight: 0.28, rank: 3 },
  URGENT: { label: 'URGENT', colorHex: 0xf97316, css: '#f97316', weight: 0.42, rank: 2 },
  NORMAL: { label: 'NORMAL', colorHex: 0x22c55e, css: '#22c55e', weight: 0.30, rank: 1 },
  AVAILABLE: { label: 'AVAILABLE', colorHex: 0x94a3b8, css: '#94a3b8', weight: 0, rank: 0 }
};

// قائمة أنواع الإصابات المتاحة للاختيار العشوائي عند توليد الحوادث
const RANDOM_INJURY_TYPES = [
  'Road Collision',
  'Multi-Vehicle Pileup',
  'Severe Head Trauma',
  'Multiple Fractures',
  'Burns & Smoke Inhalation',
  'Cardiac Emergency'
];

// الموضع الافتراضي للكاميرا الأيزومترية العلوية بحيث يظهر الطريق الدائري بالكامل
const DEFAULT_CAM_POS = new THREE.Vector3(0, 148, 138);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 0, 0);

// متجهات مؤقتة لإعادة استخدامها داخل حلقة الرسم (Animation Loop) لتقليل استهلاك الذاكرة
const _projVec = new THREE.Vector3();
const _tmpPos = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();
const _tmpPerp = new THREE.Vector3();
const _camDesiredPos = new THREE.Vector3();
const _camDesiredTarget = new THREE.Vector3();
const _followDelta = new THREE.Vector3();

// ============================================================================
// 2. بيانات جغرافية للطريق الدائري بالقاهرة الكبرى وشبكة الطرق (Graph)
// ============================================================================

// الـ 12 منطقة وتقاطعاً على الطريق الدائري مرتبة جغرافياً (عكس عقارب الساعة) + 6 مستشفيات مرتبطة بمحاور رئيسية
const roadLocations = [
  { id: 'el_moneeb', nameEn: 'El Moneeb', nameAr: 'المنيب', x: -24, y: 2.8, z: 56, isRing: true },
  { id: 'mariouteya', nameEn: 'Mariouteya', nameAr: 'المريوطية', x: -58, y: 0.3, z: 42, isRing: true },
  { id: 'el_haram', nameEn: 'El Haram', nameAr: 'الهرم', x: -76, y: 0.3, z: 16, isRing: true },
  { id: 'king_faisal', nameEn: 'King Faisal', nameAr: 'الملك فيصل', x: -76, y: 0.3, z: -16, isRing: true },
  { id: 'safat_el_laban', nameEn: 'Safat El-Laban', nameAr: 'صفط اللبن', x: -58, y: 2.8, z: -42, isRing: true },
  { id: 'shubra', nameEn: 'Shubra', nameAr: 'شبرا', x: -20, y: 0.3, z: -62, isRing: true },
  { id: 'mostorod', nameEn: 'Mostorod', nameAr: 'مسطرد', x: 22, y: 0.3, z: -60, isRing: true },
  { id: 'el_marg', nameEn: 'El Marg', nameAr: 'المرج', x: 58, y: 0.3, z: -40, isRing: true },
  { id: 'el_salam', nameEn: 'El Salam', nameAr: 'السلام', x: 76, y: 0.3, z: -12, isRing: true },
  { id: 'adly_mansour', nameEn: 'Adly Mansour', nameAr: 'عدلي منصور', x: 76, y: 0.3, z: 18, isRing: true },
  { id: 'suez_road', nameEn: 'Suez Road', nameAr: 'طريق السويس', x: 54, y: 2.4, z: 46, isRing: true },
  { id: 'autostrad', nameEn: 'Autostrad', nameAr: 'الأوتوستراد', x: 14, y: 2.4, z: 60, isRing: true },

  // 6 connected Hospital / Arterial hubs inside Greater Cairo (3 active by default, up to 6 configurable)
  { id: 'hosp_maadi', nameEn: 'Al-Salam Maadi Hospital', nameAr: 'مستشفى السلام بالمعادي', x: -2, y: 0.3, z: 40, isRing: false },
  { id: 'hosp_kasr', nameEn: 'Kasr Al-Ainy Hospital', nameAr: 'مستشفى قصر العيني', x: -8, y: 0.3, z: 6, isRing: false },
  { id: 'hosp_nasr', nameEn: 'Dar Al-Fouad Nasr City', nameAr: 'مستشفى دار الفؤاد مدينة نصر', x: 42, y: 0.3, z: 4, isRing: false },
  { id: 'hosp_haram', nameEn: 'Al-Haram Hospital', nameAr: 'مستشفى الهرم', x: -46, y: 0.3, z: 18, isRing: false },
  { id: 'hosp_sahel', nameEn: 'El-Sahel Teaching Hospital', nameAr: 'مستشفى الساحل التعليمي', x: -16, y: 0.3, z: -34, isRing: false },
  { id: 'hosp_heliopolis', nameEn: 'Heliopolis Emergency Hospital', nameAr: 'مستشفى هليوبوليس للطوارئ', x: 44, y: 0.3, z: -24, isRing: false }
];

// فهرس سريع للوصول لبيانات أي موقع عبر الـ id الخاص به
const locationById = {};
roadLocations.forEach((loc) => {
  locationById[loc.id] = loc;
});

// استخراج عقد الطريق الدائري فقط (12 عقدة)
const ringNodes = roadLocations.filter((loc) => loc.isRing);

// كتالوج المستشفيات في القاهرة الكبرى (3 نشطة افتراضياً ويمكن زيادتها حتى 6 مستشفيات)
let activeHospitalCount = 3;
let defaultBedsPerHospital = 10;

const allHospitals = [
  {
    id: 'HOSP-01',
    nodeId: 'hosp_kasr',
    nameEn: 'Kasr Al-Ainy Hospital',
    nameAr: 'مستشفى قصر العيني',
    area: 'Central Cairo · Nile Corniche',
    maxCapacity: 10,
    availableCapacity: 10,
    receivedCases: 0,
    dischargeTimers: [],
    active: true,
    model: null,
    position: new THREE.Vector3(-8, 0.3, 6)
  },
  {
    id: 'HOSP-02',
    nodeId: 'hosp_maadi',
    nameEn: 'Al-Salam Maadi Hospital',
    nameAr: 'مستشفى السلام بالمعادي',
    area: 'South Cairo · Maadi Axis',
    maxCapacity: 10,
    availableCapacity: 10,
    receivedCases: 0,
    dischargeTimers: [],
    active: true,
    model: null,
    position: new THREE.Vector3(-2, 0.3, 40)
  },
  {
    id: 'HOSP-03',
    nodeId: 'hosp_nasr',
    nameEn: 'Dar Al-Fouad Nasr City',
    nameAr: 'مستشفى دار الفؤاد مدينة نصر',
    area: 'East Cairo · Nasr City',
    maxCapacity: 10,
    availableCapacity: 10,
    receivedCases: 0,
    dischargeTimers: [],
    active: true,
    model: null,
    position: new THREE.Vector3(42, 0.3, 4)
  },
  {
    id: 'HOSP-04',
    nodeId: 'hosp_haram',
    nameEn: 'Al-Haram Hospital',
    nameAr: 'مستشفى الهرم',
    area: 'West Giza · Haram Axis',
    maxCapacity: 10,
    availableCapacity: 10,
    receivedCases: 0,
    dischargeTimers: [],
    active: false,
    model: null,
    position: new THREE.Vector3(-46, 0.3, 18)
  },
  {
    id: 'HOSP-05',
    nodeId: 'hosp_sahel',
    nameEn: 'El-Sahel Teaching Hospital',
    nameAr: 'مستشفى الساحل التعليمي',
    area: 'North Cairo · Shubra Axis',
    maxCapacity: 10,
    availableCapacity: 10,
    receivedCases: 0,
    dischargeTimers: [],
    active: false,
    model: null,
    position: new THREE.Vector3(-16, 0.3, -34)
  },
  {
    id: 'HOSP-06',
    nodeId: 'hosp_heliopolis',
    nameEn: 'Heliopolis Emergency Hospital',
    nameAr: 'مستشفى هليوبوليس للطوارئ',
    area: 'Northeast Cairo · Suez Axis',
    maxCapacity: 10,
    availableCapacity: 10,
    receivedCases: 0,
    dischargeTimers: [],
    active: false,
    model: null,
    position: new THREE.Vector3(44, 0.3, -24)
  }
];

function getActiveHospitals() {
  return allHospitals.filter((h) => h.active);
}

// إنشاء منحنى دائري مغلق (Catmull-Rom) يمر بنقاط الدائري الـ 12 لتنعيم الحواف والكباري
const ringSplinePoints = ringNodes.map((n) => new THREE.Vector3(n.x, n.y, n.z));
const ringCurve = new THREE.CatmullRomCurve3(ringSplinePoints, true, 'catmullrom', 0.45);

// شبكة الطرق (Adjacency List) لتخزين الوصلات بين كل عقدة وما يجاورها
const roadGraph = {};
roadLocations.forEach((n) => {
  roadGraph[n.id] = [];
});

// مصفوفة لتخزين مقاطع الطرق لغرض رسمها ثلاثياً لاحقاً + مقاطع المحاور الداخلية للحوادث
const allRoadSegmentsForRendering = [];
const arterialRoadSegments = [];
const arterialSegmentById = {};

// تقسيم الدائري إلى 12 قوساً متصلاً في الاتجاهين (ذهاب وعودة)
const SAMPLES_PER_RING_EDGE = 16;
for (let i = 0; i < ringNodes.length; i++) {
  const fromNode = ringNodes[i];
  const toNode = ringNodes[(i + 1) % ringNodes.length];

  const tStart = i / ringNodes.length;
  const tEnd = (i + 1) / ringNodes.length;
  const forwardPoints = [];

  for (let s = 0; s <= SAMPLES_PER_RING_EDGE; s++) {
    const t = THREE.MathUtils.lerp(tStart, tEnd, s / SAMPLES_PER_RING_EDGE) % 1;
    const pt = ringCurve.getPointAt(t);
    forwardPoints.push(pt);
  }

  forwardPoints[0] = new THREE.Vector3(fromNode.x, fromNode.y, fromNode.z);
  forwardPoints[forwardPoints.length - 1] = new THREE.Vector3(toNode.x, toNode.y, toNode.z);

  const length = computePolylineLength(forwardPoints);
  const reversePoints = forwardPoints.slice().reverse().map((p) => p.clone());

  roadGraph[fromNode.id].push({ to: toNode.id, waypoints: forwardPoints, length, isRingEdge: true });
  roadGraph[toNode.id].push({ to: fromNode.id, waypoints: reversePoints, length, isRingEdge: true });

  allRoadSegmentsForRendering.push({
    id: `ring_edge_${i}`,
    fromId: fromNode.id,
    toId: toNode.id,
    nameEn: `${fromNode.nameEn} – ${toNode.nameEn} Ring`,
    nameAr: `الدائري: ${fromNode.nameAr} - ${toNode.nameAr}`,
    points: forwardPoints,
    width: 7.4,
    isRing: true,
    length
  });
}

// دالة لربط عقدتين بمحور فرعي أو منزل/مطلع كوبري وإضافته لشبكة الطرق في الاتجاهين
function addArterialConnector(idA, idB, midControlPoints = [], nameEn = '', nameAr = '') {
  const nodeA = locationById[idA];
  const nodeB = locationById[idB];
  const pts = [
    new THREE.Vector3(nodeA.x, nodeA.y, nodeA.z),
    ...midControlPoints,
    new THREE.Vector3(nodeB.x, nodeB.y, nodeB.z)
  ];
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.4);
  const sampled = curve.getSpacedPoints(18);
  sampled[0].set(nodeA.x, nodeA.y, nodeA.z);
  sampled[sampled.length - 1].set(nodeB.x, nodeB.y, nodeB.z);

  const length = computePolylineLength(sampled);
  const reversed = sampled.slice().reverse().map((p) => p.clone());

  roadGraph[idA].push({ to: idB, waypoints: sampled, length, isRingEdge: false });
  roadGraph[idB].push({ to: idA, waypoints: reversed, length, isRingEdge: false });

  const segObj = {
    id: `art_${idA}_${idB}`,
    fromId: idA,
    toId: idB,
    nameEn: nameEn || `${nodeA.nameEn} – ${nodeB.nameEn}`,
    nameAr: nameAr || `${nodeA.nameAr} - ${nodeB.nameAr}`,
    points: sampled,
    width: 5.2,
    isRing: false,
    length
  };
  allRoadSegmentsForRendering.push(segObj);
  arterialRoadSegments.push(segObj);
  arterialSegmentById[segObj.id] = segObj;
}

addArterialConnector('el_moneeb', 'hosp_maadi', [new THREE.Vector3(-12, 1.5, 48)], 'Maadi Corniche Axis', 'محور كورنيش المعادي');
addArterialConnector('autostrad', 'hosp_maadi', [new THREE.Vector3(6, 1.3, 50)], 'Autostrad – Maadi Axis', 'محور الأوتوستراد - المعادي');
addArterialConnector('hosp_maadi', 'hosp_kasr', [new THREE.Vector3(-5, 0.3, 24)], 'Nile Corniche · Garden City', 'كورنيش النيل · جاردن سيتي');
addArterialConnector(
  'safat_el_laban',
  'hosp_kasr',
  [new THREE.Vector3(-34, 2.2, -20), new THREE.Vector3(-18, 2.4, -4)],
  'Safat El-Laban – Downtown Axis',
  'محور صفط اللبن - وسط البلد'
);
addArterialConnector('shubra', 'hosp_kasr', [new THREE.Vector3(-14, 0.3, -28)], 'Ramses – Shubra Axis', 'محور رمسيس - شبرا');
addArterialConnector('hosp_kasr', 'hosp_nasr', [new THREE.Vector3(16, 0.3, 5)], 'Abbasiya – Nasr City Axis', 'محور العباسية - مدينة نصر');
addArterialConnector('mostorod', 'hosp_nasr', [new THREE.Vector3(34, 0.3, -28)], 'Gesr El-Suez Axis', 'محور جسر السويس');
addArterialConnector('adly_mansour', 'hosp_nasr', [new THREE.Vector3(60, 0.3, 10)], 'El-Nozha – Adly Mansour Axis', 'محور النزهة - عدلي منصور');
addArterialConnector('suez_road', 'hosp_nasr', [new THREE.Vector3(48, 1.3, 24)], 'Almaza – Suez Road Axis', 'محور ألماظة - طريق السويس');

// محاور ربط المستشفيات الإضافية (عند زيادة عدد المستشفيات فوق 3)
addArterialConnector('mariouteya', 'hosp_haram', [new THREE.Vector3(-52, 0.3, 30)], 'Mariouteya – Haram Axis', 'محور المريوطية - الهرم');
addArterialConnector('el_haram', 'hosp_haram', [new THREE.Vector3(-60, 0.3, 17)], 'Al-Haram Street Axis', 'شارع الهرم الرئيسي');
addArterialConnector('king_faisal', 'hosp_haram', [new THREE.Vector3(-62, 0.3, 2)], 'King Faisal Street Axis', 'شارع الملك فيصل');
addArterialConnector('hosp_haram', 'hosp_kasr', [new THREE.Vector3(-28, 0.3, 12)], 'Giza Square – University Bridge', 'ميدان الجيزة - كوبري الجامعة');

addArterialConnector('shubra', 'hosp_sahel', [new THREE.Vector3(-18, 0.3, -48)], 'Shubra – El-Sahel Street', 'شارع شبرا - الساحل');
addArterialConnector('mostorod', 'hosp_sahel', [new THREE.Vector3(4, 0.3, -46)], 'Mostorod – El-Sahel Axis', 'محور مسطرد - الساحل');
addArterialConnector('hosp_sahel', 'hosp_kasr', [new THREE.Vector3(-12, 0.3, -14)], 'Rod El-Farag – Downtown Corniche', 'كورنيش وسط البلد - الساحل');

addArterialConnector('el_marg', 'hosp_heliopolis', [new THREE.Vector3(50, 0.3, -32)], 'El-Marg – Heliopolis Axis', 'محور المرج - مصر الجديدة');
addArterialConnector('el_salam', 'hosp_heliopolis', [new THREE.Vector3(60, 0.3, -18)], 'Salah Salem – El-Salam Axis', 'محور صلاح سالم - السلام');
addArterialConnector('hosp_heliopolis', 'hosp_nasr', [new THREE.Vector3(43, 0.3, -10)], 'Heliopolis – Nasr City Axis', 'محور مصر الجديدة - مدينة نصر');

// حساب الطول الإجمالي لمسار مكون من مجموعة نقاط متتالية
function computePolylineLength(points) {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += points[i].distanceTo(points[i - 1]);
  }
  return len;
}

// إزاحة نقاط المسار جانبياً للسير في الحارة الصحيحة دون الاصطدام بالجزيرة الوسطى
function applyLaneOffset(rawPoints, laneOffset = 1.65) {
  const result = [];
  for (let i = 0; i < rawPoints.length; i++) {
    const curr = rawPoints[i];
    const next = rawPoints[Math.min(i + 1, rawPoints.length - 1)];
    const prevPt = rawPoints[Math.max(i - 1, 0)];

    _tmpDir.subVectors(next, prevPt);
    _tmpDir.y = 0;
    if (_tmpDir.lengthSq() > 0.0001) _tmpDir.normalize();
    else _tmpDir.set(0, 0, 1);

    _tmpPerp.set(-_tmpDir.z, 0, _tmpDir.x);
    result.push(curr.clone().addScaledVector(_tmpPerp, laneOffset));
  }
  return result;
}

// خوارزمية Dijkstra لإيجاد أقصر مسار على شبكة الطرق بين عقدتين
function findShortestRoadPath(startId, goalId) {
  if (startId === goalId) {
    const n = locationById[startId];
    return {
      nodePath: [startId],
      waypoints: [new THREE.Vector3(n.x, n.y, n.z)],
      totalDistance: 0
    };
  }

  const dist = {};
  const prev = {};
  const prevEdge = {};
  const unvisited = new Set(Object.keys(roadGraph));

  for (const id of unvisited) {
    dist[id] = Infinity;
    prev[id] = null;
    prevEdge[id] = null;
  }
  dist[startId] = 0;

  while (unvisited.size > 0) {
    let current = null;
    let bestDist = Infinity;
    for (const id of unvisited) {
      if (dist[id] < bestDist) {
        bestDist = dist[id];
        current = id;
      }
    }

    if (current === null || current === goalId || bestDist === Infinity) break;
    unvisited.delete(current);

    for (const edge of roadGraph[current]) {
      if (!unvisited.has(edge.to)) continue;
      const alt = dist[current] + edge.length;
      if (alt < dist[edge.to]) {
        dist[edge.to] = alt;
        prev[edge.to] = current;
        prevEdge[edge.to] = edge;
      }
    }
  }

  if (dist[goalId] === Infinity) return null;

  const nodePath = [];
  const edges = [];
  let step = goalId;
  while (step !== null) {
    nodePath.unshift(step);
    if (prevEdge[step]) edges.unshift(prevEdge[step]);
    step = prev[step];
  }

  const mergedRaw = [];
  for (let e = 0; e < edges.length; e++) {
    const raw = edges[e].waypoints;
    for (let i = 0; i < raw.length; i++) {
      if (e > 0 && i === 0) continue;
      mergedRaw.push(raw[i]);
    }
  }

  return {
    nodePath,
    waypoints: applyLaneOffset(mergedRaw, 1.65),
    totalDistance: dist[goalId]
  };
}

// أخذ عينات لقوس على منحنى الدائري بين نقطتين t للحوادث الموضوعة بالنقر بالماوس
function sampleRingArc(fromT, toT, steps = 10) {
  let diff = toT - fromT;
  if (diff > 0.5) diff -= 1;
  if (diff < -0.5) diff += 1;
  const raw = [];
  for (let i = 0; i <= steps; i++) {
    const t = ((fromT + diff * (i / steps)) % 1 + 1) % 1;
    raw.push(ringCurve.getPointAt(t));
  }
  return raw;
}

// حساب أقصر طريق من عقدة بداية إلى أي نقطة دقيقة على منحنى الدائري
function findPathToRingPoint(startNodeId, targetRingT) {
  const n = ringNodes.length;
  const segIdx = Math.floor(((targetRingT % 1 + 1) % 1) * n) % n;
  const nodeA = ringNodes[segIdx];
  const nodeB = ringNodes[(segIdx + 1) % n];
  const tA = segIdx / n;
  const tB = ((segIdx + 1) % n) / n;

  const pathA = findShortestRoadPath(startNodeId, nodeA.id);
  const pathB = findShortestRoadPath(startNodeId, nodeB.id);

  const arcA = sampleRingArc(tA, targetRingT, 10);
  const arcB = sampleRingArc(tB, targetRingT, 10);

  const lenA = pathA ? pathA.totalDistance + computePolylineLength(arcA) : Infinity;
  const lenB = pathB ? pathB.totalDistance + computePolylineLength(arcB) : Infinity;

  const useA = lenA <= lenB;
  const basePath = useA ? pathA : pathB;
  const arcRaw = useA ? arcA : arcB;
  const arcLane = applyLaneOffset(arcRaw, 1.65);

  return {
    waypoints: [...basePath.waypoints, ...arcLane.slice(1)],
    totalDistance: useA ? lenA : lenB
  };
}

// حساب أقصر طريق من نقطة حادث مخصصة على الدائري إلى المستشفى المستهدف
function findPathFromRingPoint(startRingT, goalNodeId) {
  const n = ringNodes.length;
  const segIdx = Math.floor(((startRingT % 1 + 1) % 1) * n) % n;
  const nodeA = ringNodes[segIdx];
  const nodeB = ringNodes[(segIdx + 1) % n];
  const tA = segIdx / n;
  const tB = ((segIdx + 1) % n) / n;

  const pathA = findShortestRoadPath(nodeA.id, goalNodeId);
  const pathB = findShortestRoadPath(nodeB.id, goalNodeId);

  const arcA = sampleRingArc(startRingT, tA, 10);
  const arcB = sampleRingArc(startRingT, tB, 10);

  const lenA = pathA ? pathA.totalDistance + computePolylineLength(arcA) : Infinity;
  const lenB = pathB ? pathB.totalDistance + computePolylineLength(arcB) : Infinity;

  const useA = lenA <= lenB;
  const basePath = useA ? pathA : pathB;
  const arcRaw = useA ? arcA : arcB;
  const arcLane = applyLaneOffset(arcRaw, 1.65);

  return {
    waypoints: [...arcLane, ...basePath.waypoints.slice(1)],
    totalDistance: useA ? lenA : lenB
  };
}

// إيجاد أقرب معامل t على منحنى الدائري لنقطة ضغط المستخدم بالماوس في الفضاء ثلاثي الأبعاد
function findClosestRingCurveT(worldPoint) {
  const coarseSteps = 180;
  let bestT = 0;
  let bestSq = Infinity;
  for (let i = 0; i < coarseSteps; i++) {
    const t = i / coarseSteps;
    const pt = ringCurve.getPointAt(t, _tmpPos);
    const sq = pt.distanceToSquared(worldPoint);
    if (sq < bestSq) {
      bestSq = sq;
      bestT = t;
    }
  }
  let span = 1 / coarseSteps;
  for (let iter = 0; iter < 5; iter++) {
    const leftT = ((bestT - span) % 1 + 1) % 1;
    const rightT = ((bestT + span) % 1 + 1) % 1;
    const leftSq = ringCurve.getPointAt(leftT, _tmpPos).distanceToSquared(worldPoint);
    const rightSq = ringCurve.getPointAt(rightT, _tmpPos).distanceToSquared(worldPoint);
    if (leftSq < bestSq) {
      bestSq = leftSq;
      bestT = leftT;
    }
    if (rightSq < bestSq) {
      bestSq = rightSq;
      bestT = rightT;
    }
    span *= 0.5;
  }
  return bestT;
}

// أخذ نقطة واتجاه على أي مقطع طريق (سواء الدائري أو المحاور الداخلية) عند النسبة frac
function sampleSegmentPointAt(seg, frac) {
  const pts = seg.points;
  const clamped = THREE.MathUtils.clamp(frac, 0, 1);
  const scaled = clamped * (pts.length - 1);
  const i0 = Math.floor(scaled);
  const i1 = Math.min(pts.length - 1, i0 + 1);
  return pts[i0].clone().lerp(pts[i1], scaled - i0);
}

function getSegmentPoseAt(seg, frac, lateralOffset = 1.65) {
  const pts = seg.points;
  const clamped = THREE.MathUtils.clamp(frac, 0, 1);
  const scaled = clamped * (pts.length - 1);
  const i0 = Math.floor(scaled);
  const i1 = Math.min(pts.length - 1, i0 + 1);
  const centerPos = pts[i0].clone().lerp(pts[i1], scaled - i0);
  const prevPt = pts[Math.max(0, i0 - (i0 === i1 ? 1 : 0))];
  const nextPt = pts[Math.min(pts.length - 1, i1 + (i0 === i1 ? 1 : 0))];
  const dir = new THREE.Vector3().subVectors(nextPt, prevPt);
  dir.y = 0;
  if (dir.lengthSq() < 0.0001) dir.set(0, 0, 1);
  else dir.normalize();
  const perp = new THREE.Vector3(-dir.z, 0, dir.x);
  return {
    pos: centerPos.clone().addScaledVector(perp, lateralOffset),
    centerPos,
    yaw: Math.atan2(dir.x, dir.z)
  };
}

function findClosestSegmentT(seg, worldPoint) {
  const pts = seg.points;
  const n = pts.length - 1;
  if (n <= 0) return 0;
  let bestT = 0;
  let bestSq = Infinity;
  const ab = new THREE.Vector3();
  const ap = new THREE.Vector3();
  const proj = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    ab.subVectors(b, a);
    ap.subVectors(worldPoint, a);
    const abSq = ab.lengthSq();
    const localU = abSq > 0.00001 ? THREE.MathUtils.clamp(ap.dot(ab) / abSq, 0, 1) : 0;
    proj.copy(a).addScaledVector(ab, localU);
    const sq = proj.distanceToSquared(worldPoint);
    if (sq < bestSq) {
      bestSq = sq;
      bestT = (i + localU) / n;
    }
  }
  return bestT;
}

function sampleSegmentSubPolyline(seg, fromFrac, toFrac) {
  const pts = seg.points;
  const n = pts.length - 1;
  const f0 = THREE.MathUtils.clamp(fromFrac, 0, 1);
  const f1 = THREE.MathUtils.clamp(toFrac, 0, 1);
  const raw = [sampleSegmentPointAt(seg, f0)];
  const idx0 = f0 * n;
  const idx1 = f1 * n;
  if (f1 >= f0) {
    for (let k = Math.floor(idx0) + 1; k <= Math.ceil(idx1) - 1; k++) {
      if (k >= 0 && k < pts.length) raw.push(pts[k].clone());
    }
  } else {
    for (let k = Math.ceil(idx0) - 1; k >= Math.floor(idx1) + 1; k--) {
      if (k >= 0 && k < pts.length) raw.push(pts[k].clone());
    }
  }
  raw.push(sampleSegmentPointAt(seg, f1));
  return raw;
}

function findPathToSegmentPoint(startNodeId, seg, segT) {
  const pathA = findShortestRoadPath(startNodeId, seg.fromId);
  const pathB = findShortestRoadPath(startNodeId, seg.toId);
  const arcA = sampleSegmentSubPolyline(seg, 0, segT);
  const arcB = sampleSegmentSubPolyline(seg, 1, segT);

  const lenA = pathA ? pathA.totalDistance + computePolylineLength(arcA) : Infinity;
  const lenB = pathB ? pathB.totalDistance + computePolylineLength(arcB) : Infinity;

  const useA = lenA <= lenB;
  const basePath = useA ? pathA : pathB;
  const arcLane = applyLaneOffset(useA ? arcA : arcB, 1.65);

  return {
    waypoints:
      basePath && basePath.waypoints.length > 1
        ? [...basePath.waypoints, ...arcLane.slice(1)]
        : arcLane,
    totalDistance: useA ? lenA : lenB
  };
}

function findPathFromSegmentPoint(seg, segT, goalNodeId) {
  const pathA = findShortestRoadPath(seg.fromId, goalNodeId);
  const pathB = findShortestRoadPath(seg.toId, goalNodeId);
  const arcA = sampleSegmentSubPolyline(seg, segT, 0);
  const arcB = sampleSegmentSubPolyline(seg, segT, 1);

  const lenA = pathA ? pathA.totalDistance + computePolylineLength(arcA) : Infinity;
  const lenB = pathB ? pathB.totalDistance + computePolylineLength(arcB) : Infinity;

  const useA = lenA <= lenB;
  const basePath = useA ? pathA : pathB;
  const arcLane = applyLaneOffset(useA ? arcA : arcB, 1.65);

  return {
    waypoints:
      basePath && basePath.waypoints.length > 1
        ? [...arcLane, ...basePath.waypoints.slice(1)]
        : arcLane,
    totalDistance: useA ? lenA : lenB
  };
}

// إيجاد أقرب نقطة حقيقية لسيارة متحركة على شبكة الطرق كلها لحساب المسار دون تقريب خاطئ
function findNearestRoadSegmentPoint(worldPos) {
  let bestSeg = allRoadSegmentsForRendering[0];
  let bestT = 0;
  let bestSq = Infinity;
  for (const seg of allRoadSegmentsForRendering) {
    const t = findClosestSegmentT(seg, worldPos);
    const pt = sampleSegmentPointAt(seg, t);
    const sq = pt.distanceToSquared(worldPos);
    if (sq < bestSq) {
      bestSq = sq;
      bestSeg = seg;
      bestT = t;
    }
  }
  return { segment: bestSeg, t: bestT, distSq: bestSq };
}

function getIncidentRoadTarget(incident) {
  if (incident.segment && incident.segmentT !== null) {
    return { segment: incident.segment, t: incident.segmentT };
  }
  if (incident.ringT !== null) {
    const n = ringNodes.length;
    const normT = ((incident.ringT % 1) + 1) % 1;
    const segIdx = Math.floor(normT * n) % n;
    const localT = normT * n - segIdx;
    return { segment: allRoadSegmentsForRendering[segIdx], t: localT };
  }
  return null;
}

function findPathFromWorldPosToNode(worldPos, goalNodeId) {
  const startPose = findNearestRoadSegmentPoint(worldPos);
  return findPathFromSegmentPoint(startPose.segment, startPose.t, goalNodeId);
}

function findPathFromWorldPosToIncident(worldPos, incident) {
  const startPose = findNearestRoadSegmentPoint(worldPos);
  const sSeg = startPose.segment;
  const sT = startPose.t;
  const target = getIncidentRoadTarget(incident);

  if (target) {
    if (sSeg === target.segment) {
      const raw = sampleSegmentSubPolyline(sSeg, sT, target.t);
      return {
        waypoints: applyLaneOffset(raw, 1.65),
        totalDistance: computePolylineLength(raw)
      };
    }
    const arcA = sampleSegmentSubPolyline(sSeg, sT, 0);
    const arcB = sampleSegmentSubPolyline(sSeg, sT, 1);
    const tailA = findPathToSegmentPoint(sSeg.fromId, target.segment, target.t);
    const tailB = findPathToSegmentPoint(sSeg.toId, target.segment, target.t);

    const lenA = tailA ? computePolylineLength(arcA) + tailA.totalDistance : Infinity;
    const lenB = tailB ? computePolylineLength(arcB) + tailB.totalDistance : Infinity;
    const useA = lenA <= lenB;
    const headLane = applyLaneOffset(useA ? arcA : arcB, 1.65);
    const tailWaypoints = (useA ? tailA : tailB).waypoints;
    return {
      waypoints: [...headLane, ...tailWaypoints.slice(1)],
      totalDistance: useA ? lenA : lenB
    };
  }

  return findPathFromSegmentPoint(sSeg, sT, incident.nodeId);
}

// ============================================================================
// 3. تهيئة مشهد Three.js (المصيّر، الكاميرا، أدوات التحكم، والإضاءة)
// ============================================================================

const canvas = document.getElementById('three-canvas');
const viewportEl = document.getElementById('map-viewport');
const labelsLayer = document.getElementById('labels-layer');

// اكتشاف ما إذا كان المتصفح يعمل بمعالج رسوميات برمجي (مثل SwiftShader) لتخفيف الظلال وضمان سلاسة الإطارات
const isSoftwareGl = (() => {
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
})();

// إعداد مُصيّر WebGL مع معايرة الألوان والإضاءة السينمائية
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !isSoftwareGl,
  powerPreference: 'high-performance'
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = !isSoftwareGl;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// إنشاء المشهد النهاري الخرائطي الواضح مع سماء فاتحة وضباب خفيف
const scene = new THREE.Scene();
const SKY_COLOR = 0xe8eff7;
scene.background = new THREE.Color(SKY_COLOR);
scene.fog = new THREE.FogExp2(SKY_COLOR, 0.0014);

// بيئة إضاءة محيطية لتحسين وضوح المباني وسيارات الإسعاف والمستشفيات
const pmremGenerator = new THREE.PMREMGenerator(renderer);
scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
pmremGenerator.dispose();

// كاميرا منظور علوي مائل (إيزومتري تقريبي) مع تحكم OrbitControls (تدوير، تقريب، وتحريك)
const camera = new THREE.PerspectiveCamera(36, 1, 1, 700);
camera.position.copy(DEFAULT_CAM_POS);
camera.lookAt(DEFAULT_CAM_TARGET);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = !isSoftwareGl;
controls.dampingFactor = 0.07;
controls.enableRotate = true;
controls.enableZoom = true;
controls.enablePan = true;
controls.minDistance = 24;
controls.maxDistance = 270;
controls.maxPolarAngle = Math.PI * 0.45;
controls.target.copy(DEFAULT_CAM_TARGET);

let cameraResetActive = false;
let cameraFocusTarget = null;
let cameraFocusPos = null;
let followedAmbulanceId = null;
let followInitTransition = false;
const lastFollowedPos = new THREE.Vector3();

controls.addEventListener('start', () => {
  cameraResetActive = false;
  cameraFocusTarget = null;
  cameraFocusPos = null;
  followInitTransition = false;
});

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
});

const hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.25);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.85);
sunLight.position.set(85, 135, 70);
sunLight.castShadow = !isSoftwareGl;
sunLight.shadow.mapSize.width = 2048;
sunLight.shadow.mapSize.height = 2048;
sunLight.shadow.camera.near = 20;
sunLight.shadow.camera.far = 360;
const shadowBound = 115;
sunLight.shadow.camera.left = -shadowBound;
sunLight.shadow.camera.right = shadowBound;
sunLight.shadow.camera.top = shadowBound;
sunLight.shadow.camera.bottom = -shadowBound;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.02;
scene.add(sunLight);

const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
rimLight.position.set(-90, 60, -80);
scene.add(rimLight);

// ============================================================================
// 4. بناء البيئة ثلاثية الأبعاد للقاهرة الكبرى والطريق الدائري والمباني
// ============================================================================

const ringRoadMeshes = [];
const allRoadMeshes = [];
const sceneThemeRefs = {
  groundMat: null,
  desertMat: null,
  cityDiskMat: null,
  nileMat: null,
  bankMat: null,
  pyramidMat: null,
  roadMat: null,
  arterialMat: null,
  medianMat: null,
  pierMat: null,
  lampMat: null,
  roofMat: null,
  bldgInst: null,
  buildingCandidates: [],
  padMats: []
};

// بناء الأرضية الصحراوية، الكتلة العمرانية، مجرى نهر النيل، وأهرامات الجيزة كمعالم جغرافية
function buildGroundAndNile() {
  const groundGeo = new THREE.PlaneGeometry(520, 520);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.95,
    metalness: 0.02
  });
  sceneThemeRefs.groundMat = groundMat;
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const desertRingGeo = new THREE.RingGeometry(88, 240, 64);
  const desertMat = new THREE.MeshStandardMaterial({
    color: 0xefe6d5,
    roughness: 0.96,
    metalness: 0.01
  });
  sceneThemeRefs.desertMat = desertMat;
  const desertRing = new THREE.Mesh(desertRingGeo, desertMat);
  desertRing.rotation.x = -Math.PI / 2;
  desertRing.position.y = 0.01;
  desertRing.receiveShadow = true;
  scene.add(desertRing);

  const cityDiskGeo = new THREE.CircleGeometry(82, 64);
  const cityDiskMat = new THREE.MeshStandardMaterial({
    color: 0xedf2f7,
    roughness: 0.92,
    metalness: 0.02
  });
  sceneThemeRefs.cityDiskMat = cityDiskMat;
  const cityDisk = new THREE.Mesh(cityDiskGeo, cityDiskMat);
  cityDisk.rotation.x = -Math.PI / 2;
  cityDisk.position.y = 0.02;
  cityDisk.receiveShadow = true;
  scene.add(cityDisk);

  const nilePoints = [
    new THREE.Vector3(-14, 0.08, 175),
    new THREE.Vector3(-12, 0.08, 95),
    new THREE.Vector3(-14, 0.08, 56),
    new THREE.Vector3(-15, 0.08, 22),
    new THREE.Vector3(-18, 0.08, -8),
    new THREE.Vector3(-24, 0.08, -42),
    new THREE.Vector3(-28, 0.08, -85),
    new THREE.Vector3(-34, 0.08, -175)
  ];
  const nileCurve = new THREE.CatmullRomCurve3(nilePoints);
  const nileRibbon = createRibbonGeometry(nileCurve.getPoints(90), 11.5, 0.05);
  const nileMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    roughness: 0.25,
    metalness: 0.35
  });
  sceneThemeRefs.nileMat = nileMat;
  const nileMesh = new THREE.Mesh(nileRibbon, nileMat);
  nileMesh.position.y = 0.05;
  nileMesh.receiveShadow = true;
  scene.add(nileMesh);

  const bankRibbon = createRibbonGeometry(nileCurve.getPoints(90), 14.5, 0.03);
  const bankMat = new THREE.MeshStandardMaterial({
    color: 0x86efac,
    roughness: 0.9
  });
  sceneThemeRefs.bankMat = bankMat;
  const bankMesh = new THREE.Mesh(bankRibbon, bankMat);
  bankMesh.position.y = 0.03;
  scene.add(bankMesh);

  const pyramidMat = new THREE.MeshStandardMaterial({
    color: 0xd9b98b,
    roughness: 0.88,
    metalness: 0.04
  });
  sceneThemeRefs.pyramidMat = pyramidMat;
  const pyramidSpecs = [
    { x: -124, z: 46, r: 10, h: 12 },
    { x: -138, z: 60, r: 8.5, h: 10.5 },
    { x: -148, z: 72, r: 5.5, h: 6.5 }
  ];
  pyramidSpecs.forEach((p) => {
    const geo = new THREE.ConeGeometry(p.r, p.h, 4);
    const mesh = new THREE.Mesh(geo, pyramidMat);
    mesh.position.set(p.x, p.h / 2, p.z);
    mesh.rotation.y = Math.PI / 4;
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = true;
    scene.add(mesh);
  });
}

// دالة هندسية لبناء شريط ثلاثي الأبعاد (طريق أو نهر) بسُمك وحواف من سلسلة نقاط
function createRibbonGeometry(points, width, thickness = 0.28) {
  const halfW = width * 0.5;
  const positions = [];
  const normals = [];
  const indices = [];

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const next = points[Math.min(i + 1, points.length - 1)];
    const prev = points[Math.max(i - 1, 0)];

    const dir = new THREE.Vector3().subVectors(next, prev);
    dir.y = 0;
    if (dir.lengthSq() < 0.0001) dir.set(0, 0, 1);
    dir.normalize();

    const perp = new THREE.Vector3(-dir.z, 0, dir.x);

    const leftTop = new THREE.Vector3(p.x - perp.x * halfW, p.y, p.z - perp.z * halfW);
    const rightTop = new THREE.Vector3(p.x + perp.x * halfW, p.y, p.z + perp.z * halfW);
    const leftBot = new THREE.Vector3(leftTop.x, Math.max(0, p.y - thickness), leftTop.z);
    const rightBot = new THREE.Vector3(rightTop.x, Math.max(0, p.y - thickness), rightTop.z);

    positions.push(
      leftTop.x, leftTop.y, leftTop.z,
      rightTop.x, rightTop.y, rightTop.z,
      leftBot.x, leftBot.y, leftBot.z,
      rightBot.x, rightBot.y, rightBot.z
    );
    normals.push(0, 1, 0, 0, 1, 0, -perp.x, 0, -perp.z, perp.x, 0, perp.z);

    if (i < points.length - 1) {
      const base = i * 4;
      const nextBase = (i + 1) * 4;
      indices.push(base + 0, base + 1, nextBase + 0);
      indices.push(base + 1, nextBase + 1, nextBase + 0);
      indices.push(base + 0, nextBase + 0, base + 2);
      indices.push(base + 2, nextBase + 0, nextBase + 2);
      indices.push(base + 1, base + 3, nextBase + 1);
      indices.push(base + 3, nextBase + 3, nextBase + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// بناء جسم الطريق الدائري، الجزيرة الوسطى، الأعمدة الخرسانية للكباري، التخطيط الأبيض، وأعمدة الإنارة واللافتات
function buildRoadNetwork() {
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.85,
    metalness: 0.06
  });

  const arterialMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.85,
    metalness: 0.06
  });

  const medianMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.75,
    metalness: 0.08
  });

  const pierMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.82,
    metalness: 0.08
  });

  sceneThemeRefs.roadMat = roadMat;
  sceneThemeRefs.arterialMat = arterialMat;
  sceneThemeRefs.medianMat = medianMat;
  sceneThemeRefs.pierMat = pierMat;

  allRoadSegmentsForRendering.forEach((seg) => {
    const geo = createRibbonGeometry(seg.points, seg.width, seg.isRing ? 0.55 : 0.4);
    const mesh = new THREE.Mesh(geo, seg.isRing ? roadMat : arterialMat);
    mesh.receiveShadow = true;
    mesh.castShadow = !isSoftwareGl;
    mesh.userData.roadSegment = seg;
    scene.add(mesh);
    allRoadMeshes.push(mesh);

    if (seg.isRing) {
      ringRoadMeshes.push(mesh);

      const raised = seg.points.map((p) => new THREE.Vector3(p.x, p.y + 0.36, p.z));
      const medGeo = createRibbonGeometry(raised, 0.55, 0.36);
      const medMesh = new THREE.Mesh(medGeo, medianMat);
      medMesh.castShadow = !isSoftwareGl;
      scene.add(medMesh);
    }

    for (let i = 2; i < seg.points.length - 1; i += 4) {
      const pt = seg.points[i];
      if (pt.y > 0.85) {
        const pierH = pt.y - 0.25;
        const pierGeo = new THREE.CylinderGeometry(0.55, 0.72, pierH, 8);
        const pier = new THREE.Mesh(pierGeo, pierMat);
        pier.position.set(pt.x, pierH / 2, pt.z);
        pier.castShadow = !isSoftwareGl;
        pier.receiveShadow = true;
        scene.add(pier);
      }
    }
  });

  const ringSamplePoints = ringCurve.getPoints(260);
  const dashGeo = new THREE.BoxGeometry(0.24, 0.04, 1.4);
  const dashMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.5,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  const dashMesh = new THREE.InstancedMesh(dashGeo, dashMat, ringSamplePoints.length * 2);
  const dummy = new THREE.Object3D();
  let dashIdx = 0;

  for (let i = 0; i < ringSamplePoints.length; i++) {
    const p = ringSamplePoints[i];
    const next = ringSamplePoints[(i + 1) % ringSamplePoints.length];
    const dir = new THREE.Vector3().subVectors(next, p);
    dir.y = 0;
    dir.normalize();
    const perp = new THREE.Vector3(-dir.z, 0, dir.x);
    const yaw = Math.atan2(dir.x, dir.z);

    [-1.95, 1.95].forEach((offset) => {
      dummy.position.set(p.x + perp.x * offset, p.y + 0.04, p.z + perp.z * offset);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      dashMesh.setMatrixAt(dashIdx++, dummy.matrix);
    });
  }
  dashMesh.instanceMatrix.needsUpdate = true;
  dashMesh.computeBoundingSphere();
  scene.add(dashMesh);

  const lightCount = 48;
  const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 4.2, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.35 });
  const polesInst = new THREE.InstancedMesh(poleGeo, poleMat, lightCount);

  const lampGeo = new THREE.BoxGeometry(0.7, 0.18, 0.35);
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xfef3c7,
    emissiveIntensity: 0.35
  });
  sceneThemeRefs.lampMat = lampMat;
  const lampsInst = new THREE.InstancedMesh(lampGeo, lampMat, lightCount);

  for (let i = 0; i < lightCount; i++) {
    const t = i / lightCount;
    const pt = ringCurve.getPointAt(t);
    const tangent = ringCurve.getTangentAt(t);
    tangent.y = 0;
    tangent.normalize();
    const yaw = Math.atan2(tangent.x, tangent.z);

    dummy.position.set(pt.x, pt.y + 2.2, pt.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    polesInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(pt.x, pt.y + 4.3, pt.z);
    dummy.updateMatrix();
    lampsInst.setMatrixAt(i, dummy.matrix);
  }
  polesInst.instanceMatrix.needsUpdate = true;
  polesInst.computeBoundingSphere();
  lampsInst.instanceMatrix.needsUpdate = true;
  lampsInst.computeBoundingSphere();
  scene.add(polesInst);
  scene.add(lampsInst);

  const gantryMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.45, metalness: 0.25 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.5, roughness: 0.4 });

  ringNodes.forEach((loc, idx) => {
    const t = idx / ringNodes.length;
    const tangent = ringCurve.getTangentAt(t);
    tangent.y = 0;
    tangent.normalize();
    const yaw = Math.atan2(tangent.x, tangent.z);

    const gantry = new THREE.Group();
    gantry.position.set(loc.x, loc.y, loc.z);
    gantry.rotation.y = yaw;

    const pLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 4.6, 8), pillarMat);
    pLeft.position.set(-4.1, 2.3, 0);
    const pRight = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 4.6, 8), pillarMat);
    pRight.position.set(4.1, 2.3, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.35, 0.35), pillarMat);
    beam.position.set(0, 4.5, 0);
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.15, 0.22), gantryMat);
    signBoard.position.set(0, 4.5, 0);

    gantry.add(pLeft, pRight, beam, signBoard);
    scene.add(gantry);
  });
}

// التأكد من عدم وضع أي مبنى فوق الطريق الدائري أو المحاور أو مجرى النيل
function isClearOfRoads(x, z, minClearance = 8.5) {
  if (x > -34 && x < -4 && Math.abs(z) < 120) {
    const nileX = -15 - (z < 0 ? Math.abs(z) * 0.14 : 0);
    if (Math.abs(x - nileX) < 11.5) return false;
  }

  for (const seg of allRoadSegmentsForRendering) {
    for (let i = 0; i < seg.points.length; i += 2) {
      const p = seg.points[i];
      const dx = x - p.x;
      const dz = z - p.z;
      if (dx * dx + dz * dz < minClearance * minClearance) {
        return false;
      }
    }
  }
  return true;
}

// توليد مباني وأحياء القاهرة المحيطة باستخدام InstancedMesh لأعلى أداء رسم ممكن
function buildCairoBuildings() {
  let seed = 4219;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  }

  const buildingCandidates = [];
  for (let gx = -102; gx <= 102; gx += 9.5) {
    for (let gz = -88; gz <= 88; gz += 9.5) {
      const jx = gx + (rand() - 0.5) * 3.5;
      const jz = gz + (rand() - 0.5) * 3.5;
      const radial = Math.sqrt(jx * jx + jz * jz);
      if (radial > 106) continue;
      if (!isClearOfRoads(jx, jz, 8.8)) continue;
      if (allHospitals.some((h) => Math.hypot(jx - h.position.x, jz - h.position.z) < 10)) continue;

      const w = 3.2 + rand() * 3.4;
      const d = 3.2 + rand() * 3.4;
      const distCenter = radial / 90;
      const h = (3.5 + rand() * 8.5) * (1.25 - distCenter * 0.45);
      buildingCandidates.push({ x: jx, z: jz, w, d, h, tone: rand() });
    }
  }

  const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
  const bldgMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.08
  });
  const bldgInst = new THREE.InstancedMesh(bldgGeo, bldgMat, buildingCandidates.length);
  bldgInst.castShadow = !isSoftwareGl;
  bldgInst.receiveShadow = true;

  const roofGeo = new THREE.BoxGeometry(0.86, 0.18, 0.86);
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.85
  });
  const roofInst = new THREE.InstancedMesh(roofGeo, roofMat, buildingCandidates.length);
  sceneThemeRefs.roofMat = roofMat;
  sceneThemeRefs.bldgInst = bldgInst;
  sceneThemeRefs.buildingCandidates = buildingCandidates;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const cairoTones = [0xf8fafc, 0xe2e8f0, 0xcbd5e1, 0xdbeafe, 0xe7e5e4];

  buildingCandidates.forEach((b, i) => {
    dummy.position.set(b.x, b.h * 0.5, b.z);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    bldgInst.setMatrixAt(i, dummy.matrix);

    const paletteHex = cairoTones[Math.floor(b.tone * cairoTones.length)];
    color.setHex(paletteHex);
    bldgInst.setColorAt(i, color);

    dummy.position.set(b.x, b.h + 0.09, b.z);
    dummy.scale.set(b.w, 1, b.d);
    dummy.updateMatrix();
    roofInst.setMatrixAt(i, dummy.matrix);
  });

  bldgInst.instanceMatrix.needsUpdate = true;
  if (bldgInst.instanceColor) bldgInst.instanceColor.needsUpdate = true;
  bldgInst.computeBoundingSphere();
  roofInst.instanceMatrix.needsUpdate = true;
  roofInst.computeBoundingSphere();

  scene.add(bldgInst);
  scene.add(roofInst);
}

// ============================================================================
// 5. بناء النماذج ثلاثية الأبعاد للمستشفيات، سيارات الإسعاف، العلامات، والمرور
// ============================================================================

// بناء مجسم مستشفى متعدد الأجزاء (مبنى رئيسي، جناح جانبي، واجهة زجاجية، وعلامة + حمراء)
function createHospitalModel(hosp) {
  const group = new THREE.Group();
  group.position.copy(hosp.position);

  const padMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 });
  sceneThemeRefs.padMats.push(padMat);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.4, 8.5), padMat);
  pad.position.y = 0.2;
  pad.receiveShadow = true;
  group.add(pad);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.08 });
  const mainWing = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.2, 4.4), wallMat);
  mainWing.position.set(0, 2.8, -0.6);
  mainWing.castShadow = !isSoftwareGl;
  mainWing.receiveShadow = true;
  group.add(mainWing);

  const sideWing = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.6, 5.8), wallMat);
  sideWing.position.set(-2.4, 2.0, 0.4);
  sideWing.castShadow = !isSoftwareGl;
  group.add(sideWing);

  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.15, metalness: 0.7 });
  const glassBand = new THREE.Mesh(new THREE.BoxGeometry(7.3, 1.3, 4.5), glassMat);
  glassBand.position.set(0, 3.2, -0.6);
  group.add(glassBand);

  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.4, metalness: 0.3 });
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.3, 2.4), canopyMat);
  canopy.position.set(1.6, 2.0, 2.6);
  group.add(canopy);

  const crossMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 0.8,
    roughness: 0.3
  });
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.35, 2.4), crossMat);
  crossV.position.set(0, 5.58, -0.6);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.35, 0.75), crossMat);
  crossH.position.set(0, 5.58, -0.6);
  group.add(crossV, crossH);
  group.visible = hosp.active;
  hosp.model = group;

  scene.add(group);
  return group;
}

// مصفوفة مجسمات غير مرئية حول سيارات الإسعاف لتسهيل النقر عليها بالماوس لتتبعها بالكاميرا
const ambulanceHitProxies = [];

// بناء مجسم سيارة إسعاف متكامل (هيكل، كابينة، شريط تصنيف لوني، سارينة مضيئة، وعجلات)
function createAmbulanceModel(ambNumber, ambId) {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.3,
    metalness: 0.15
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.75,
    metalness: 0.2
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.1,
    metalness: 0.8
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.85,
    metalness: 0.1
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: CLASSIFICATIONS.AVAILABLE.colorHex,
    emissive: CLASSIFICATIONS.AVAILABLE.colorHex,
    emissiveIntensity: 0.35,
    roughness: 0.35
  });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.35, 3.85), chassisMat);
  chassis.position.set(0, 0.4, 0);
  chassis.castShadow = !isSoftwareGl;
  group.add(chassis);

  const rearBox = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.35, 2.5), bodyMat);
  rearBox.position.set(0, 1.22, -0.58);
  rearBox.castShadow = !isSoftwareGl;
  group.add(rearBox);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.66, 1.05, 1.25), bodyMat);
  cab.position.set(0, 1.05, 1.22);
  cab.castShadow = !isSoftwareGl;
  group.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.56, 0.14), glassMat);
  windshield.position.set(0, 1.22, 1.82);
  windshield.rotation.x = -0.2;
  group.add(windshield);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.28, 2.54), stripeMat);
  stripe.position.set(0, 1.15, -0.58);
  group.add(stripe);

  const beaconLeftMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.0
  });
  const beaconRightMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    emissive: 0x3b82f6,
    emissiveIntensity: 1.0
  });
  const beaconLeft = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.2, 0.35), beaconLeftMat);
  beaconLeft.position.set(-0.36, 1.98, 0.6);
  const beaconRight = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.2, 0.35), beaconRightMat);
  beaconRight.position.set(0.36, 1.98, 0.6);
  group.add(beaconLeft, beaconRight);

  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.26, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelPositions = [
    [-0.86, 0.38, 1.2],
    [0.86, 0.38, 1.2],
    [-0.86, 0.38, -1.15],
    [0.86, 0.38, -1.15]
  ];
  wheelPositions.forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, wy, wz);
    group.add(w);
  });

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfef08a,
    emissiveIntensity: 0.9
  });
  const headL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.1), headMat);
  headL.position.set(-0.55, 0.72, 1.88);
  const headR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.1), headMat);
  headR.position.set(0.55, 0.72, 1.88);
  group.add(headL, headR);

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 4.2, 6.2),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.set(0, 1.4, 0);
  hitProxy.userData.ambulanceId = ambId;
  group.add(hitProxy);
  ambulanceHitProxies.push(hitProxy);

  scene.add(group);
  return {
    mesh: group,
    stripeMat,
    beaconLeftMat,
    beaconRightMat,
    ambNumber
  };
}

// إنشاء علامة حادث مضيئة على الخريطة (حلقة أرضية + عمود ضوئي + ماسة دوارة بلون التصنيف)
function createIncidentMarkerMesh(classification) {
  const info = CLASSIFICATIONS[classification];
  const group = new THREE.Group();

  const mat = new THREE.MeshStandardMaterial({
    color: info.colorHex,
    emissive: info.colorHex,
    emissiveIntensity: 0.85,
    roughness: 0.25
  });

  const ringGeo = new THREE.RingGeometry(1.5, 2.2, 24);
  const ringMat = new THREE.MeshBasicMaterial({
    color: info.colorHex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.22;
  group.add(ring);

  const beamGeo = new THREE.CylinderGeometry(0.22, 0.45, 5.2, 12);
  const beamMat = new THREE.MeshBasicMaterial({
    color: info.colorHex,
    transparent: true,
    opacity: 0.42
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = 2.6;
  group.add(beam);

  const diamondGeo = new THREE.OctahedronGeometry(1.15, 0);
  const diamond = new THREE.Mesh(diamondGeo, mat);
  diamond.position.y = 5.4;
  group.add(diamond);

  scene.add(group);
  return { group, diamond, ring };
}

// مؤشر التصويب ثلاثي الأبعاد الذي يتبع الماوس عند تفعيل وضع "إضافة حادث بالنقر على الدائري"
const placementReticle = new THREE.Group();
const reticleOuter = new THREE.Mesh(
  new THREE.RingGeometry(2.1, 2.8, 28),
  new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
);
reticleOuter.rotation.x = -Math.PI / 2;
reticleOuter.position.y = 0.28;
const reticlePin = new THREE.Mesh(
  new THREE.ConeGeometry(0.9, 2.6, 8),
  new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.85 })
);
reticlePin.rotation.x = Math.PI;
reticlePin.position.y = 2.4;
placementReticle.add(reticleOuter, reticlePin);
placementReticle.visible = false;
scene.add(placementReticle);

// إنشاء سيارات مرورية تتحرك في الاتجاهين على كامل شبكة الطرق (الطريق الدائري + المحاور الداخلية للقاهرة)
const trafficCars = [];

function buildClosedTrafficCurve(nodeSequence) {
  const pts = [];
  for (let i = 0; i < nodeSequence.length; i++) {
    const fromId = nodeSequence[i];
    const toId = nodeSequence[(i + 1) % nodeSequence.length];
    const edge = (roadGraph[fromId] || []).find((e) => e.to === toId);
    if (edge && edge.waypoints.length > 0) {
      for (let w = 0; w < edge.waypoints.length - 1; w++) {
        pts.push(edge.waypoints[w].clone());
      }
    } else {
      const n = locationById[fromId];
      if (n) pts.push(new THREE.Vector3(n.x, n.y, n.z));
    }
  }
  return pts.length >= 4 ? new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.25) : null;
}

function buildRingTraffic() {
  const carColors = [0x94a3b8, 0x38bdf8, 0xfbbf24, 0x64748b, 0xe2e8f0, 0x475569];
  const bodyGeo = new THREE.BoxGeometry(1.3, 0.55, 2.6);
  const cabinGeo = new THREE.BoxGeometry(1.1, 0.45, 1.35);
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.7 });

  const cityCircuits = [
    { curve: ringCurve, count: 24, laneWidth: 1.85, baseSpeed: 0.012 },
    {
      curve: buildClosedTrafficCurve(['el_haram', 'hosp_haram', 'hosp_kasr', 'safat_el_laban', 'king_faisal']),
      count: 6,
      laneWidth: 1.35,
      baseSpeed: 0.022
    },
    {
      curve: buildClosedTrafficCurve(['el_moneeb', 'hosp_maadi', 'hosp_kasr', 'hosp_nasr', 'suez_road', 'autostrad']),
      count: 8,
      laneWidth: 1.35,
      baseSpeed: 0.018
    },
    {
      curve: buildClosedTrafficCurve(['shubra', 'hosp_sahel', 'mostorod', 'el_marg', 'hosp_heliopolis', 'hosp_nasr', 'hosp_kasr']),
      count: 8,
      laneWidth: 1.35,
      baseSpeed: 0.017
    },
    {
      curve: buildClosedTrafficCurve(['adly_mansour', 'hosp_nasr', 'hosp_heliopolis', 'el_salam']),
      count: 6,
      laneWidth: 1.35,
      baseSpeed: 0.026
    },
    {
      curve: buildClosedTrafficCurve(['mariouteya', 'hosp_haram', 'hosp_kasr', 'hosp_maadi', 'el_moneeb']),
      count: 6,
      laneWidth: 1.35,
      baseSpeed: 0.020
    }
  ];

  cityCircuits.forEach((route, routeIdx) => {
    if (!route.curve) return;
    for (let i = 0; i < route.count; i++) {
      const carGroup = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color: carColors[(i + routeIdx) % carColors.length],
        roughness: 0.4,
        metalness: 0.35
      });
      const body = new THREE.Mesh(bodyGeo, mat);
      body.position.y = 0.45;
      const cabin = new THREE.Mesh(cabinGeo, cabinMat);
      cabin.position.set(0, 0.9, -0.1);
      carGroup.add(body, cabin);
      scene.add(carGroup);

      const dirSign = i % 2 === 0 ? 1 : -1;
      trafficCars.push({
        mesh: carGroup,
        curve: route.curve,
        t: (i / route.count + (dirSign > 0 ? 0 : 0.03) + routeIdx * 0.07) % 1,
        dirSign,
        speed: (route.baseSpeed + (i % 4) * 0.0022) * dirSign,
        laneOffset: dirSign > 0 ? route.laneWidth : -route.laneWidth
      });
    }
  });
}

// تحريك جميع السيارات المدنية على الطريق الدائري والمحاور الداخلية في الخريطة كلها
function updateTraffic(dt) {
  for (let i = 0; i < trafficCars.length; i++) {
    const car = trafficCars[i];
    car.t = (car.t + car.speed * dt + 1) % 1;

    const pt = car.curve.getPointAt(car.t, _tmpPos);
    const tangent = car.curve.getTangentAt(car.t, _tmpDir);
    tangent.y = 0;
    if (tangent.lengthSq() > 0.0001) tangent.normalize();
    else tangent.set(0, 0, 1);

    if (car.dirSign < 0) tangent.negate();
    _tmpPerp.set(-tangent.z, 0, tangent.x);

    car.mesh.position.set(
      pt.x + _tmpPerp.x * car.laneOffset,
      pt.y + 0.06,
      pt.z + _tmpPerp.z * car.laneOffset
    );
    car.mesh.rotation.y = Math.atan2(tangent.x, tangent.z);
  }
}

// استدعاء دوال بناء المشهد عند بدء التشغيل
buildGroundAndNile();
buildRoadNetwork();
buildCairoBuildings();
allHospitals.forEach((h) => createHospitalModel(h));
buildRingTraffic();
updateTraffic(0);

// ============================================================================
// 6. حالة المحاكاة: أسطول سيارات الإسعاف القابل للزيادة، الحوادث، والطابور
// ============================================================================

// نقاط التمركز الموزعة حول الدائري لدعم من 1 إلى 12 سيارة إسعاف
const AMBULANCE_START_POOL = [
  'el_haram',
  'shubra',
  'adly_mansour',
  'autostrad',
  'mariouteya',
  'mostorod',
  'suez_road',
  'safat_el_laban',
  'el_moneeb',
  'el_marg',
  'king_faisal',
  'el_salam'
];
let targetAmbulanceCount = 4;
const ambulances = [];

// حساب موضع واتجاه سيارة الإسعاف داخل حارة الطريق عند عقدة معينة
function getRingNodeLanePose(nodeId, lateralOffset = 1.65) {
  const idx = ringNodes.findIndex((n) => n.id === nodeId);
  const loc = locationById[nodeId];
  if (idx === -1) {
    return { pos: new THREE.Vector3(loc.x, loc.y + 0.08, loc.z), yaw: 0 };
  }
  const t = idx / ringNodes.length;
  const tangent = ringCurve.getTangentAt(t);
  tangent.y = 0;
  tangent.normalize();
  const perp = new THREE.Vector3(-tangent.z, 0, tangent.x);
  return {
    pos: new THREE.Vector3(
      loc.x + perp.x * lateralOffset,
      loc.y + 0.08,
      loc.z + perp.z * lateralOffset
    ),
    yaw: Math.atan2(tangent.x, tangent.z)
  };
}

// حساب موضع واتجاه نقطة مخصصة على منحنى الدائري باستخدام المعامل t
function getRingPoseAtT(t, lateralOffset = 1.65) {
  const pt = ringCurve.getPointAt(t);
  const tangent = ringCurve.getTangentAt(t);
  tangent.y = 0;
  tangent.normalize();
  const perp = new THREE.Vector3(-tangent.z, 0, tangent.x);
  return {
    pos: new THREE.Vector3(
      pt.x + perp.x * lateralOffset,
      pt.y + 0.08,
      pt.z + perp.z * lateralOffset
    ),
    yaw: Math.atan2(tangent.x, tangent.z)
  };
}

// إنشاء سيارة إسعاف واحدة بالمؤشر i وإضافتها للمشهد والملصقات
function spawnSingleAmbulance(index) {
  const numStr = String(index + 1).padStart(2, '0');
  const ambId = `AMB-${numStr}`;
  const startNodeId = AMBULANCE_START_POOL[index % AMBULANCE_START_POOL.length];
  const startLoc = locationById[startNodeId];
  const pose = getRingNodeLanePose(startNodeId, 1.65);
  const model = createAmbulanceModel(numStr, ambId);
  model.mesh.position.copy(pose.pos);
  model.mesh.rotation.y = pose.yaw;

  const labelEl = document.createElement('div');
  labelEl.className = 'amb-label class-AVAILABLE';
  labelEl.innerHTML = `<span class="amb-label-id">AMBULANCE ${numStr}</span><span class="amb-label-class">AVAILABLE</span>`;
  labelsLayer.appendChild(labelEl);

  const ambObj = {
    id: ambId,
    labelTitle: `AMBULANCE ${numStr}`,
    homeNodeId: startNodeId,
    currentNodeId: startNodeId,
    currentLocationText: `${startLoc.nameEn} · ${startLoc.nameAr}`,
    destinationText: 'Standby',
    classification: 'AVAILABLE',
    vehicleStatus: 'Available',
    state: 'available',
    position: pose.pos.clone(),
    rotationY: pose.yaw,
    waypoints: [],
    waypointIndex: 0,
    speed: 22,
    pickupTimer: 0,
    assignedSlot: null,
    assignedHospital: null,
    activeTimeAccum: 0,
    model,
    labelEl
  };

  ambulances.push(ambObj);
  return ambObj;
}

// تهيئة أسطول سيارات الإسعاف بالعدد المطلوب (الافتراضي 4)
function createAmbulances() {
  for (let i = 0; i < targetAmbulanceCount; i++) {
    spawnSingleAmbulance(i);
  }
}

// تعديل عدد سيارات الإسعاف ديناميكياً أثناء المحاكاة (من 1 إلى 12)
function setAmbulanceCount(newCount) {
  const clamped = Math.max(1, Math.min(12, Math.round(Number(newCount) || 4)));
  targetAmbulanceCount = clamped;

  while (ambulances.length < clamped) {
    spawnSingleAmbulance(ambulances.length);
  }

  while (ambulances.length > clamped) {
    const removed = ambulances.pop();
    if (followedAmbulanceId === removed.id) {
      stopFollowingAmbulance();
    }
    if (removed.assignedSlot) {
      const slot = removed.assignedSlot;
      slot.assignedAmbulanceId = null;
      slot.status = 'Waiting (Re-queued)';
      enqueueSlot(slot);
    }
    scene.remove(removed.model.mesh);
    const proxyIdx = ambulanceHitProxies.findIndex((p) => p.userData.ambulanceId === removed.id);
    if (proxyIdx !== -1) ambulanceHitProxies.splice(proxyIdx, 1);
    if (removed.labelEl && removed.labelEl.parentNode) {
      removed.labelEl.parentNode.removeChild(removed.labelEl);
    }
  }

  // تصريف الحالات المنتظرة في الطابور إذا تمت إضافة سيارات جديدة
  while (waitingQueue.length > 0) {
    if (dispatchMode === 'smart') sortWaitingQueueByPriority();
    const nextSlot = waitingQueue[0];
    if (tryDispatchSlot(nextSlot)) {
      waitingQueue.shift();
    } else {
      break;
    }
  }

  refreshDashboardUI();
}

// تعديل عدد المستشفيات النشطة (1–6) وعدد الأسرة لكل مستشفى ديناميكياً
function setHospitalConfig(newCount, bedsPerHosp) {
  const count = Math.max(1, Math.min(allHospitals.length, Math.round(Number(newCount) || 3)));
  const beds = Math.max(5, Math.min(25, Math.round(Number(bedsPerHosp) || 10)));
  activeHospitalCount = count;
  defaultBedsPerHospital = beds;

  allHospitals.forEach((h, idx) => {
    h.active = idx < count;
    h.maxCapacity = beds;
    h.availableCapacity = Math.max(0, beds - h.dischargeTimers.length);
    if (h.model) {
      h.model.visible = h.active;
    }
  });

  // إعادة توجيه أي سيارة متجهة حالياً إلى مستشفى تم تعطيله من موقعها الفعلي على الطريق
  ambulances.forEach((amb) => {
    if (amb.state === 'en_route_hospital' && amb.assignedHospital && !amb.assignedHospital.active && amb.assignedSlot) {
      const inc = amb.assignedSlot.incident;
      const hospMatch = assignBestHospital(inc);
      if (hospMatch) {
        amb.assignedHospital = hospMatch.hospital;
        amb.destinationText = `${hospMatch.hospital.nameEn} · ${hospMatch.hospital.nameAr}`;
        amb.assignedSlot.status = `En Route to ${hospMatch.hospital.nameEn}`;
        const reroute = findPathFromWorldPosToNode(amb.position, hospMatch.hospital.nodeId);
        if (reroute) {
          amb.waypoints = [amb.position.clone(), ...reroute.waypoints];
          amb.waypointIndex = 1;
        }
      }
    }
  });

  refreshDashboardUI();
}

const staticMapLabels = [];
let showRoadLabels = true;

// إنشاء الملصقات النصية الثابتة فوق أسماء مناطق الدائري والمستشفيات
function createStaticLabels() {
  ringNodes.forEach((loc) => {
    const el = document.createElement('div');
    el.className = 'road-label';
    el.innerHTML = `${loc.nameEn}<span class="ar-text">${loc.nameAr}</span>`;
    labelsLayer.appendChild(el);
    staticMapLabels.push({
      el,
      pos: new THREE.Vector3(loc.x, loc.y + 4.8, loc.z),
      isRoad: true,
      hospitalId: null
    });
  });

  allHospitals.forEach((h) => {
    const el = document.createElement('div');
    el.className = 'hospital-label';
    el.innerHTML = `<span class="hosp-tag">H</span>${h.nameEn}`;
    labelsLayer.appendChild(el);
    staticMapLabels.push({
      el,
      pos: new THREE.Vector3(h.position.x, h.position.y + 6.4, h.position.z),
      isRoad: false,
      hospitalId: h.id
    });
  });
}

createAmbulances();
createStaticLabels();

// متغيرات التحكم في حالة المحاكاة وسرعتها وخوارزمية التوجيه
let isRunning = false;
let simSpeed = 1;
let simTime = 0;
let autoIncidentCooldown = 0.5;
let incidentCounter = 0;
let dispatchMode = 'smart';
let composerSelectedSeverity = 'CRITICAL';

const placementMode = {
  active: false,
  severity: 'RANDOM'
};

const incidents = []; // مصفوفة الحوادث النشطة (قد يحتوي الحادث الواحد على أكثر من مصاب)
const waitingQueue = []; // طابور انتظار المصابين عند انشغال جميع سيارات الإسعاف

// إحصائيات المحاكاة الحية المحسوبة من الأحداث الفعلية
const simStats = {
  totalIncidents: 0,
  totalPatients: 0,
  completedMissions: 0,
  criticalCases: 0,
  urgentCases: 0,
  normalCases: 0,
  totalResponseTime: 0,
  respondedCount: 0,
  totalActiveTime: 0,
  totalFleetTime: 0,
  missionLog: []
};

// إحصائيات مقارنة زمن الاستجابة بين التوجيه التقليدي (FIFO) والتوجيه الذكي (Smart Priority)
const comparisonStats = {
  fifo: { count: 0, totalTime: 0, criticalCount: 0, criticalTime: 0 },
  smart: { count: 0, totalTime: 0, criticalCount: 0, criticalTime: 0 }
};

// سجل نقاط الاستجابة الحي للرسم البياني وسجل الأحداث المختصر في لوحة Command Center
const responseHistory = [];
const liveEventFeed = [];

function pushEventFeed(kind, text) {
  liveEventFeed.unshift({
    kind,
    time: formatSimClock(simTime),
    text
  });
  if (liveEventFeed.length > 16) liveEventFeed.pop();
}

// إحصائيات مقارنة الأداء قبل وبعد زيادة عدد سيارات الإسعاف والمستشفيات
const BASELINE_MAX_AMBULANCES = 4;
const BASELINE_MAX_HOSPITALS = 3;
const scaleComparisonStats = {
  before: {
    responseCount: 0,
    responseTime: 0,
    missionCount: 0,
    missionTime: 0,
    configLabel: '4 Amb · 3 Hosp'
  },
  after: {
    responseCount: 0,
    responseTime: 0,
    missionCount: 0,
    missionTime: 0,
    configLabel: '>4 Amb / >3 Hosp'
  }
};

function isScaledConfigActive() {
  return ambulances.length > BASELINE_MAX_AMBULANCES || activeHospitalCount > BASELINE_MAX_HOSPITALS;
}

// ============================================================================
// 7. محرك إنشاء الحوادث متعددة المصابين، طابور الأولوية، والاستحواذ الذكي
// ============================================================================

function pickRandomClassification() {
  const r = Math.random();
  if (r < CLASSIFICATIONS.CRITICAL.weight) return 'CRITICAL';
  if (r < CLASSIFICATIONS.CRITICAL.weight + CLASSIFICATIONS.URGENT.weight) return 'URGENT';
  return 'NORMAL';
}

function pickRandomInjuryType() {
  return RANDOM_INJURY_TYPES[Math.floor(Math.random() * RANDOM_INJURY_TYPES.length)];
}

function pickRandomMapIncidentSpot() {
  const occupiedKeys = new Set();
  incidents.forEach((inc) => {
    if (inc.segment) occupiedKeys.add(inc.segment.id);
    if (inc.nodeId) occupiedKeys.add(inc.nodeId);
  });

  // 55% interior Cairo & Giza arterial axes, 45% Ring Road nodes & stretches
  const preferInterior = Math.random() < 0.55 && arterialRoadSegments.length > 0;
  if (preferInterior) {
    const freeArt = arterialRoadSegments.filter((seg) => !occupiedKeys.has(seg.id));
    const pool = freeArt.length > 0 ? freeArt : arterialRoadSegments;
    const seg = pool[Math.floor(Math.random() * pool.length)];
    return {
      type: 'segment',
      segment: seg,
      segmentT: 0.28 + Math.random() * 0.44
    };
  }

  const freeNodes = ringNodes.filter((n) => !occupiedKeys.has(n.id));
  const pool = freeNodes.length > 0 ? freeNodes : ringNodes;
  return {
    type: 'node',
    node: pool[Math.floor(Math.random() * pool.length)]
  };
}

// إضافة مصاب إلى طابور الانتظار مع ترتيبه حسب الأولوية إذا كان الوضع الذكي مفعلاً
function enqueueSlot(slot) {
  waitingQueue.push(slot);
  if (dispatchMode === 'smart') {
    sortWaitingQueueByPriority();
  }
}

// ترتيب طابور الانتظار بحيث تتقدم الحالات الحرجة (CRITICAL) ثم العاجلة (URGENT) ثم العادية (NORMAL)
function sortWaitingQueueByPriority() {
  waitingQueue.sort((a, b) => {
    const rankDiff = CLASSIFICATIONS[b.classification].rank - CLASSIFICATIONS[a.classification].rank;
    if (rankDiff !== 0) return rankDiff;
    return a.createdAt - b.createdAt;
  });
}

// تحديث نص علامة الحادث على الخريطة لإظهار عدد المصابين المتبقيين ونوع الإصابة
function updateIncidentLabel(incident) {
  if (!incident.labelEl) return;
  const countBadge =
    incident.remainingToPickUp === incident.totalPatients
      ? `${incident.totalPatients} Injured`
      : `${incident.remainingToPickUp}/${incident.totalPatients} Left`;
  incident.labelEl.innerHTML = `
    <span class="inc-map-top">${incident.id} · ${incident.classification} · ${countBadge}</span>
    <span class="inc-map-sub">${escapeHtml(incident.injuryType)}</span>
  `;
}

// حماية النصوص المدخلة من المستخدم عند عرضها داخل HTML
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// إنشاء حادث جديد (بمصاب واحد أو عدة مصابين) على أي طريق بالخريطة وتوجيه سيارة إسعاف لكل مصاب أو وضعه في الطابور
function createEmergencyIncident(options = {}) {
  incidentCounter += 1;
  const classification = options.classification || pickRandomClassification();
  const totalPatients = Math.max(1, Math.min(100, Math.round(options.injuredCount || (1 + Math.floor(Math.random() * 3)))));
  const rawInjury = (options.injuryType || '').trim();
  const injuryType = rawInjury || pickRandomInjuryType();
  const id = `INC-${String(incidentCounter).padStart(3, '0')}`;

  let loc;
  let markerPos;
  let locationName;
  let ringT = null;
  let targetSegment = null;
  let targetSegmentT = null;

  if (options.segment && options.segmentT !== undefined && options.segmentT !== null) {
    targetSegment = options.segment;
    targetSegmentT = THREE.MathUtils.clamp(options.segmentT, 0.05, 0.95);
    const pose = getSegmentPoseAt(targetSegment, targetSegmentT, 1.85);
    markerPos = pose.pos.clone();
    markerPos.y = Math.max(0.3, markerPos.y - 0.08);
    const fromLoc = locationById[targetSegment.fromId];
    const toLoc = locationById[targetSegment.toId];
    loc = targetSegmentT <= 0.5 ? fromLoc : toLoc;
    locationName = `${targetSegment.nameEn} · ${targetSegment.nameAr}`;
  } else if (options.customRingT !== undefined && options.customRingT !== null) {
    ringT = ((options.customRingT % 1) + 1) % 1;
    const pose = getRingPoseAtT(ringT, 2.1);
    markerPos = pose.pos.clone();
    markerPos.y = Math.max(0.3, markerPos.y - 0.08);
    const nearId = getNearestNodeId(markerPos, true);
    loc = locationById[nearId];
    locationName = `Near ${loc.nameEn} · بالقرب من ${loc.nameAr}`;
  } else if (options.locationId && arterialSegmentById[options.locationId]) {
    targetSegment = arterialSegmentById[options.locationId];
    targetSegmentT = 0.48;
    const pose = getSegmentPoseAt(targetSegment, targetSegmentT, 1.85);
    markerPos = pose.pos.clone();
    markerPos.y = Math.max(0.3, markerPos.y - 0.08);
    loc = locationById[targetSegment.fromId];
    locationName = `${targetSegment.nameEn} · ${targetSegment.nameAr}`;
  } else if (options.locationId && locationById[options.locationId]) {
    loc = locationById[options.locationId];
    const lanePose = getRingNodeLanePose(loc.id, 2.1);
    markerPos = lanePose.pos.clone();
    markerPos.y = loc.y;
    locationName = `${loc.nameEn} · ${loc.nameAr}`;
  } else {
    const picked = pickRandomMapIncidentSpot();
    if (picked.type === 'segment') {
      targetSegment = picked.segment;
      targetSegmentT = picked.segmentT;
      const pose = getSegmentPoseAt(targetSegment, targetSegmentT, 1.85);
      markerPos = pose.pos.clone();
      markerPos.y = Math.max(0.3, markerPos.y - 0.08);
      loc = locationById[targetSegment.fromId];
      locationName = `${targetSegment.nameEn} · ${targetSegment.nameAr}`;
    } else {
      loc = picked.node;
      const lanePose = getRingNodeLanePose(loc.id, 2.1);
      markerPos = lanePose.pos.clone();
      markerPos.y = loc.y;
      locationName = `${loc.nameEn} · ${loc.nameAr}`;
    }
  }

  const markerVisual = createIncidentMarkerMesh(classification);
  markerVisual.group.position.copy(markerPos);

  const labelEl = document.createElement('div');
  labelEl.className = `incident-map-label class-${classification}`;
  labelsLayer.appendChild(labelEl);

  const incident = {
    id,
    nodeId: loc.id,
    ringT,
    segment: targetSegment,
    segmentT: targetSegmentT,
    locationName,
    classification,
    injuryType,
    totalPatients,
    remainingToPickUp: totalPatients,
    deliveredPatients: 0,
    dispatchStrategy: dispatchMode,
    createdAt: simTime,
    slots: [],
    position: markerPos,
    visual: markerVisual,
    labelEl
  };

  updateIncidentLabel(incident);
  incidents.push(incident);

  simStats.totalIncidents += 1;
  simStats.totalPatients += totalPatients;
  if (classification === 'CRITICAL') simStats.criticalCases += 1;
  else if (classification === 'URGENT') simStats.urgentCases += 1;
  else simStats.normalCases += 1;

  pushEventFeed('info', `New incident reported - ${classification} (${locationName.split('·')[0].trim()})`);

  // Dispatch 1 ambulance per injured patient; excess patients wait in the queue
  const initialScaleBucket = isScaledConfigActive() ? 'after' : 'before';
  const initialScaleLabel = `${ambulances.length} Amb · ${activeHospitalCount} Hosp`;
  const initialDispatchMode = dispatchMode;
  for (let p = 1; p <= totalPatients; p++) {
    const slot = {
      slotId: `${id}-P${p}`,
      patientNumber: p,
      incident,
      classification,
      dispatchStrategy: initialDispatchMode,
      scaleBucket: initialScaleBucket,
      scaleConfigLabel: initialScaleLabel,
      createdAt: simTime,
      assignedAmbulanceId: null,
      status: 'Waiting for Ambulance'
    };
    incident.slots.push(slot);

    const dispatched = tryDispatchSlot(slot);
    if (!dispatched) {
      if (dispatchMode === 'smart' && classification === 'CRITICAL') {
        const preempted = tryPreemptNormalForCritical(slot);
        if (!preempted) {
          enqueueSlot(slot);
        }
      } else {
        enqueueSlot(slot);
      }
    }
  }

  refreshDashboardUI();
  return incident;
}

function getRouteToIncident(fromNodeId, incident) {
  if (incident.segment && incident.segmentT !== null) {
    return findPathToSegmentPoint(fromNodeId, incident.segment, incident.segmentT);
  }
  if (incident.ringT !== null) {
    return findPathToRingPoint(fromNodeId, incident.ringT);
  }
  return findShortestRoadPath(fromNodeId, incident.nodeId);
}

// اختيار أقرب سيارة إسعاف متاحة أو في طريق العودة بناءً على موقعها الفعلي على شبكة الطرق
function findNearestAvailableAmbulance(incident) {
  let bestAmb = null;
  let bestPath = null;
  let bestDist = Infinity;

  for (const amb of ambulances) {
    if (amb.state !== 'available' && amb.state !== 'returning') continue;
    const path =
      amb.state === 'returning'
        ? findPathFromWorldPosToIncident(amb.position, incident)
        : getRouteToIncident(amb.currentNodeId, incident);
    if (path && path.totalDistance < bestDist) {
      bestDist = path.totalDistance;
      bestAmb = amb;
      bestPath = path;
    }
  }

  return bestAmb ? { ambulance: bestAmb, path: bestPath } : null;
}

// اختيار أنسب مستشفى نشط لنقل المصاب (يوازن بين أقرب مسافة على الطريق وتوفر الأسرة)
function assignBestHospital(incident) {
  let bestHosp = null;
  let bestPath = null;
  let bestScore = Infinity;

  for (const hosp of getActiveHospitals()) {
    let path;
    if (incident.segment && incident.segmentT !== null) {
      path = findPathFromSegmentPoint(incident.segment, incident.segmentT, hosp.nodeId);
    } else if (incident.ringT !== null) {
      path = findPathFromRingPoint(incident.ringT, hosp.nodeId);
    } else {
      path = findShortestRoadPath(incident.nodeId, hosp.nodeId);
    }
    if (!path) continue;
    const penalty = hosp.availableCapacity > 0 ? 0 : 10000;
    const score = path.totalDistance + penalty;
    if (score < bestScore) {
      bestScore = score;
      bestHosp = hosp;
      bestPath = path;
    }
  }

  return bestHosp ? { hospital: bestHosp, path: bestPath } : null;
}

// إسناد سيارة إسعاف محددة لمهمة نقل أحد المصابين وتحديث مسارها ومظهرها
function assignAmbulanceToSlot(ambulance, slot, path) {
  const inc = slot.incident;
  ambulance.state = 'en_route_incident';
  ambulance.classification = slot.classification;
  ambulance.vehicleStatus = `Dispatched (Patient ${slot.patientNumber}/${inc.totalPatients})`;
  ambulance.destinationText = inc.locationName;
  ambulance.assignedSlot = slot;
  ambulance.assignedHospital = null;
  ambulance.waypoints = [ambulance.position.clone(), ...path.waypoints];
  ambulance.waypointIndex = 1;

  slot.status = `Assigned to ${ambulance.labelTitle}`;
  slot.assignedAmbulanceId = ambulance.id;

  pushEventFeed('dispatch', `${ambulance.labelTitle} dispatched to ${inc.id} (${slot.classification})`);
  updateAmbulanceAppearance(ambulance);
}

// محاولة إرسال أقرب سيارة إسعاف متاحة لمصاب واحد
function tryDispatchSlot(slot) {
  const match = findNearestAvailableAmbulance(slot.incident);
  if (!match) return false;
  assignAmbulanceToSlot(match.ambulance, slot, match.path);
  return true;
}

// ميزة التوجيه الذكي: تحويل سيارة متجهة لحالة عادية (NORMAL) لتنقذ حالة حرجة (CRITICAL) فوراً من موقعها الفعلي
function tryPreemptNormalForCritical(criticalSlot) {
  let bestAmb = null;
  let bestPath = null;
  let bestDist = Infinity;

  for (const amb of ambulances) {
    if (
      amb.state === 'en_route_incident' &&
      amb.assignedSlot &&
      amb.assignedSlot.classification === 'NORMAL'
    ) {
      const path = findPathFromWorldPosToIncident(amb.position, criticalSlot.incident);
      if (path && path.totalDistance < bestDist) {
        bestDist = path.totalDistance;
        bestAmb = amb;
        bestPath = path;
      }
    }
  }

  if (!bestAmb) return false;

  const oldNormalSlot = bestAmb.assignedSlot;
  oldNormalSlot.assignedAmbulanceId = null;
  oldNormalSlot.status = 'Waiting (Preempted by CRITICAL)';
  enqueueSlot(oldNormalSlot);

  assignAmbulanceToSlot(bestAmb, criticalSlot, bestPath);

  const preemptMsg = `${bestAmb.labelTitle} preempted ${oldNormalSlot.slotId} (NORMAL) for ${criticalSlot.slotId} (CRITICAL)`;
  simStats.missionLog.unshift({
    time: formatSimClock(simTime),
    text: preemptMsg
  });
  if (simStats.missionLog.length > 20) simStats.missionLog.pop();
  pushEventFeed('preempt', preemptMsg);

  return true;
}

function updateAmbulanceAppearance(amb) {
  const info = CLASSIFICATIONS[amb.classification];
  amb.model.stripeMat.color.setHex(info.colorHex);
  amb.model.stripeMat.emissive.setHex(info.colorHex);
  amb.model.stripeMat.emissiveIntensity = amb.classification === 'AVAILABLE' ? 0.15 : 0.65;

  amb.labelEl.className = `amb-label class-${amb.classification}`;
  amb.labelEl.innerHTML = `<span class="amb-label-id">${amb.labelTitle}</span><span class="amb-label-class">${amb.classification}</span>`;

  if (followedAmbulanceId === amb.id) {
    updateFollowBanner();
  }
}

function removeIncidentVisual(incident) {
  if (incident.visual) {
    scene.remove(incident.visual.group);
    incident.visual = null;
  }
  if (incident.labelEl && incident.labelEl.parentNode) {
    incident.labelEl.parentNode.removeChild(incident.labelEl);
    incident.labelEl = null;
  }
}

function getNearestNodeId(pos, ringOnly = false) {
  const pool = ringOnly ? ringNodes : roadLocations;
  let nearestId = pool[0].id;
  let bestSq = Infinity;
  for (const loc of pool) {
    const dx = pos.x - loc.x;
    const dz = pos.z - loc.z;
    const sq = dx * dx + dz * dz;
    if (sq < bestSq) {
      bestSq = sq;
      nearestId = loc.id;
    }
  }
  return nearestId;
}

// تحريك سيارات الإسعاف على مسارات الطرق في كل خطوة زمنية ومعالجة سارينة الطوارئ والتقاط المصاب
function advanceAmbulances(dt) {
  for (const amb of ambulances) {
    if (amb.state !== 'available' && amb.state !== 'returning') {
      amb.activeTimeAccum += dt;
      simStats.totalActiveTime += dt;
    }

    if (amb.state !== 'available') {
      const flash = Math.sin(simTime * 14 + Number(amb.model.ambNumber)) > 0;
      amb.model.beaconLeftMat.emissiveIntensity = flash ? 2.2 : 0.25;
      amb.model.beaconRightMat.emissiveIntensity = flash ? 0.25 : 2.2;
    } else {
      amb.model.beaconLeftMat.emissiveIntensity = 0.2;
      amb.model.beaconRightMat.emissiveIntensity = 0.2;
    }

    if (amb.state === 'picking_up') {
      amb.pickupTimer -= dt;
      if (amb.pickupTimer <= 0) {
        const slot = amb.assignedSlot;
        const inc = slot.incident;

        inc.remainingToPickUp = Math.max(0, inc.remainingToPickUp - 1);
        if (inc.remainingToPickUp <= 0) {
          removeIncidentVisual(inc);
        } else {
          updateIncidentLabel(inc);
        }

        const hospMatch = assignBestHospital(inc);
        if (hospMatch) {
          amb.assignedHospital = hospMatch.hospital;
          amb.state = 'en_route_hospital';
          amb.vehicleStatus = `Transporting P${slot.patientNumber}/${inc.totalPatients}`;
          amb.destinationText = `${hospMatch.hospital.nameEn} · ${hospMatch.hospital.nameAr}`;
          slot.status = `En Route to ${hospMatch.hospital.nameEn}`;
          amb.waypoints = [amb.position.clone(), ...hospMatch.path.waypoints];
          amb.waypointIndex = 1;
        }
      }
      continue;
    }

    if (
      (amb.state === 'en_route_incident' ||
        amb.state === 'en_route_hospital' ||
        amb.state === 'returning') &&
      amb.waypoints.length > 0
    ) {
      let remainingMove = amb.speed * dt;

      while (remainingMove > 0 && amb.waypointIndex < amb.waypoints.length) {
        const target = amb.waypoints[amb.waypointIndex];
        _tmpDir.subVectors(target, amb.position);
        _tmpDir.y = 0;
        const flatDist = _tmpDir.length();
        const fullDist = target.distanceTo(amb.position);

        if (fullDist <= remainingMove || fullDist < 0.05) {
          amb.position.copy(target);
          amb.position.y = target.y + 0.08;
          remainingMove -= fullDist;
          amb.waypointIndex += 1;
        } else {
          const ratio = remainingMove / fullDist;
          amb.position.lerp(target, ratio);
          if (flatDist > 0.01) {
            const targetYaw = Math.atan2(_tmpDir.x, _tmpDir.z);
            amb.rotationY = lerpAngle(amb.rotationY, targetYaw, Math.min(1, dt * 10));
          }
          remainingMove = 0;
        }
      }

      const nearId = getNearestNodeId(amb.position);
      amb.currentNodeId = nearId;
      const nearLoc = locationById[nearId];
      amb.currentLocationText = `${nearLoc.nameEn} · ${nearLoc.nameAr}`;

      amb.model.mesh.position.copy(amb.position);
      amb.model.mesh.rotation.y = amb.rotationY;

      if (amb.waypointIndex >= amb.waypoints.length) {
        onAmbulanceArrived(amb);
      }
    }
  }
}

function lerpAngle(a, b, t) {
  const twoPi = Math.PI * 2;
  const diff = ((((b - a + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
  return a + diff * t;
}

// معالجة وصول سيارة الإسعاف إلى موقع الحادث أو إلى المستشفى أو إلى نقطة التمركز
function onAmbulanceArrived(amb) {
  if (amb.state === 'en_route_incident') {
    const slot = amb.assignedSlot;
    const inc = slot.incident;
    const responseSeconds = Math.max(0.5, simTime - slot.createdAt);
    simStats.totalResponseTime += responseSeconds;
    simStats.respondedCount += 1;

    const modeKey = slot.dispatchStrategy === 'fifo' ? 'fifo' : 'smart';
    comparisonStats[modeKey].count += 1;
    comparisonStats[modeKey].totalTime += responseSeconds;
    if (slot.classification === 'CRITICAL') {
      comparisonStats[modeKey].criticalCount += 1;
      comparisonStats[modeKey].criticalTime += responseSeconds;
    }

    responseHistory.push({
      t: Math.round(simTime),
      mode: modeKey,
      val: Number(responseSeconds.toFixed(1))
    });
    if (responseHistory.length > 36) responseHistory.shift();

    // تسجيل زمن الاستجابة في مقارنة التوسع حسب حالة الأسطول والمستشفيات وقت نشوء البلاغ
    const scaleKey = slot.scaleBucket || (isScaledConfigActive() ? 'after' : 'before');
    scaleComparisonStats[scaleKey].responseCount += 1;
    scaleComparisonStats[scaleKey].responseTime += responseSeconds;
    scaleComparisonStats[scaleKey].configLabel =
      slot.scaleConfigLabel || `${ambulances.length} Amb · ${activeHospitalCount} Hosp`;
    slot.scaleBucket = scaleKey;

    amb.state = 'picking_up';
    amb.pickupTimer = 2.4;
    amb.vehicleStatus = `Picking Up P${slot.patientNumber}/${inc.totalPatients}`;
    slot.status = 'Patient Pickup in Progress';
  } else if (amb.state === 'en_route_hospital') {
    const hosp = amb.assignedHospital;
    const slot = amb.assignedSlot;
    const inc = slot.incident;

    // تسجيل الزمن الكلي للمهمة حتى التوصيل للمستشفى في مقارنة التوسع
    const totalMissionSeconds = Math.max(1.0, simTime - slot.createdAt);
    const missionScaleKey = slot.scaleBucket || (isScaledConfigActive() ? 'after' : 'before');
    scaleComparisonStats[missionScaleKey].missionCount += 1;
    scaleComparisonStats[missionScaleKey].missionTime += totalMissionSeconds;
    scaleComparisonStats[missionScaleKey].configLabel =
      slot.scaleConfigLabel || `${ambulances.length} Amb · ${activeHospitalCount} Hosp`;

    // Deduct 1 hospital bed per patient delivered and maintain exact occupied invariant
    if (hosp) {
      hosp.receivedCases += 1;
      if (hosp.availableCapacity > 0) {
        hosp.dischargeTimers.push(36);
        hosp.availableCapacity = Math.max(0, hosp.maxCapacity - hosp.dischargeTimers.length);
      }
    }

    slot.status = `Delivered to ${hosp ? hosp.nameEn : 'Hospital'}`;
    inc.deliveredPatients += 1;
    if (inc.deliveredPatients >= inc.totalPatients) {
      const incIdx = incidents.indexOf(inc);
      if (incIdx !== -1) incidents.splice(incIdx, 1);
    }

    simStats.completedMissions += 1;
    const deliverMsg = `${amb.labelTitle} delivered ${inc.id} P${slot.patientNumber}/${inc.totalPatients} (${inc.injuryType}) to ${hosp.nameEn}`;
    simStats.missionLog.unshift({
      time: formatSimClock(simTime),
      text: deliverMsg
    });
    if (simStats.missionLog.length > 20) simStats.missionLog.pop();
    pushEventFeed('delivered', `Patient arrived at ${hosp.nameEn} (${amb.labelTitle})`);

    amb.assignedSlot = null;
    amb.assignedHospital = null;
    amb.classification = 'AVAILABLE';
    amb.state = 'available';
    amb.vehicleStatus = 'Available';
    amb.destinationText = 'Standby';
    updateAmbulanceAppearance(amb);

    if (waitingQueue.length > 0) {
      if (dispatchMode === 'smart') sortWaitingQueueByPriority();
      const nextSlot = waitingQueue.shift();
      tryDispatchSlot(nextSlot);
    } else {
      const returnPath = findShortestRoadPath(amb.currentNodeId, amb.homeNodeId);
      if (returnPath && returnPath.waypoints.length > 1) {
        amb.state = 'returning';
        amb.vehicleStatus = 'Available (Returning)';
        amb.destinationText = `${locationById[amb.homeNodeId].nameEn} Post`;
        amb.waypoints = [amb.position.clone(), ...returnPath.waypoints];
        amb.waypointIndex = 1;
      }
    }
  } else if (amb.state === 'returning') {
    amb.state = 'available';
    amb.vehicleStatus = 'Available';
    amb.destinationText = 'Standby';
    amb.waypoints = [];
  }
}

// محاكاة تعافي المرضى داخل المستشفيات وإعادة تحرير الأسرة المشغولة بدقة
function updateHospitalDischarges(dt) {
  for (const hosp of allHospitals) {
    let changed = false;
    for (let i = hosp.dischargeTimers.length - 1; i >= 0; i--) {
      hosp.dischargeTimers[i] -= dt;
      if (hosp.dischargeTimers[i] <= 0) {
        hosp.dischargeTimers.splice(i, 1);
        changed = true;
      }
    }
    if (changed) {
      hosp.availableCapacity = Math.max(0, hosp.maxCapacity - hosp.dischargeTimers.length);
    }
  }
}

function animateIncidentMarkers(elapsed) {
  for (const inc of incidents) {
    if (!inc.visual) continue;
    inc.visual.diamond.rotation.y = elapsed * 2.4;
    inc.visual.diamond.position.y = 5.4 + Math.sin(elapsed * 3.5) * 0.45;
    const pulseScale = 1 + Math.sin(elapsed * 4) * 0.16;
    inc.visual.ring.scale.set(pulseScale, pulseScale, 1);
  }
}

// ============================================================================
// 8. التفاعل ثلاثي الأبعاد بالماوس (Raycasting): إضافة حادث أو تتبع سيارة إسعاف
// ============================================================================

const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
let pointerDownPos = { x: 0, y: 0 };
let lastHoverCheck = 0;

function updatePointerNdc(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
}

function updateReticleAppearance() {
  const colorKey = placementMode.severity === 'RANDOM' ? 'CRITICAL' : placementMode.severity;
  const hex = CLASSIFICATIONS[colorKey].colorHex;
  reticleOuter.material.color.setHex(hex);
  reticlePin.material.color.setHex(hex);
}

canvas.addEventListener('pointerdown', (e) => {
  pointerDownPos.x = e.clientX;
  pointerDownPos.y = e.clientY;
});

canvas.addEventListener('pointermove', (e) => {
  if (!placementMode.active) {
    if (placementReticle.visible) placementReticle.visible = false;
    return;
  }
  const now = performance.now();
  if (now - lastHoverCheck < 35) return;
  lastHoverCheck = now;

  updatePointerNdc(e.clientX, e.clientY);
  raycaster.setFromCamera(pointerNdc, camera);
  const hits = raycaster.intersectObjects(allRoadMeshes, false);

  if (hits.length > 0 && hits[0].object.userData.roadSegment) {
    const seg = hits[0].object.userData.roadSegment;
    const segT = findClosestSegmentT(seg, hits[0].point);
    const pose = getSegmentPoseAt(seg, segT, 0);
    placementReticle.position.set(pose.centerPos.x, pose.centerPos.y - 0.05, pose.centerPos.z);
    placementReticle.visible = true;
    updateReticleAppearance();
  } else {
    placementReticle.visible = false;
  }
});

canvas.addEventListener('pointerleave', () => {
  placementReticle.visible = false;
});

canvas.addEventListener('pointerup', (e) => {
  const moveDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
  if (moveDist > 6 || e.button !== 0) return;

  updatePointerNdc(e.clientX, e.clientY);
  raycaster.setFromCamera(pointerNdc, camera);

  if (placementMode.active) {
    const roadHits = raycaster.intersectObjects(allRoadMeshes, false);
    if (roadHits.length > 0 && roadHits[0].object.userData.roadSegment) {
      const seg = roadHits[0].object.userData.roadSegment;
      const segT = findClosestSegmentT(seg, roadHits[0].point);
      const forcedClass = placementMode.severity === 'RANDOM' ? null : placementMode.severity;
      const injuredCount = parseInt(ui.mapInjuredCount.value, 10) || 1;
      const injuryType = ui.mapInjuryType.value.trim() || 'Road Collision';
      createEmergencyIncident({
        classification: forcedClass,
        injuredCount,
        injuryType,
        segment: seg,
        segmentT: segT
      });
    }
    return;
  }

  const ambHits = raycaster.intersectObjects(ambulanceHitProxies, false);
  if (ambHits.length > 0) {
    const ambId = ambHits[0].object.userData.ambulanceId;
    if (ambId) startFollowingAmbulance(ambId);
  }
});

// ============================================================================
// 9. نظام كاميرا التتبع اللحظي لسيارات الإسعاف (Follow Camera)
// ============================================================================

// تفعيل تتبع الكاميرا لسيارة إسعاف محددة مع انتقال سلس نحوها
function startFollowingAmbulance(ambId) {
  const amb = ambulances.find((a) => a.id === ambId);
  if (!amb) return;

  followedAmbulanceId = ambId;
  cameraResetActive = false;
  cameraFocusTarget = null;
  cameraFocusPos = null;
  followInitTransition = true;
  lastFollowedPos.copy(amb.position);

  updateFollowBanner();
  refreshDashboardUI();
}

function stopFollowingAmbulance() {
  followedAmbulanceId = null;
  followInitTransition = false;
  ui.followBanner.classList.add('hidden');
  refreshDashboardUI();
}

function focusCameraOnHospital(hosp) {
  if (!hosp) return;
  stopFollowingAmbulance();
  cameraResetActive = false;
  cameraFocusTarget = new THREE.Vector3(hosp.position.x, hosp.position.y + 1.5, hosp.position.z);
  cameraFocusPos = new THREE.Vector3(hosp.position.x + 28, hosp.position.y + 34, hosp.position.z + 32);
}

function zoomCameraByFactor(factor) {
  const offset = camera.position.clone().sub(controls.target);
  const currentDist = offset.length();
  const nextDist = THREE.MathUtils.clamp(currentDist * factor, controls.minDistance, controls.maxDistance);
  offset.setLength(nextDist);
  camera.position.copy(controls.target).add(offset);
  cameraResetActive = false;
  cameraFocusTarget = null;
  cameraFocusPos = null;
}

function updateFollowBanner() {
  const amb = ambulances.find((a) => a.id === followedAmbulanceId);
  if (!amb) {
    ui.followBanner.classList.add('hidden');
    return;
  }
  ui.followBanner.classList.remove('hidden');
  ui.followBannerText.textContent = `Tracking ${amb.labelTitle} · ${amb.classification}`;
}

function updateCameraTracking(realDt) {
  if (followedAmbulanceId) {
    const amb = ambulances.find((a) => a.id === followedAmbulanceId);
    if (!amb) {
      stopFollowingAmbulance();
      return;
    }

    if (followInitTransition) {
      const alpha = 1 - Math.exp(-5.5 * realDt);
      _camDesiredTarget.set(amb.position.x, amb.position.y + 1.5, amb.position.z);
      const backX = -Math.sin(amb.rotationY) * 24;
      const backZ = -Math.cos(amb.rotationY) * 24;
      _camDesiredPos.set(amb.position.x + backX, amb.position.y + 19, amb.position.z + backZ);

      controls.target.lerp(_camDesiredTarget, alpha);
      camera.position.lerp(_camDesiredPos, alpha);
      lastFollowedPos.copy(amb.position);

      if (
        camera.position.distanceTo(_camDesiredPos) < 0.6 &&
        controls.target.distanceTo(_camDesiredTarget) < 0.3
      ) {
        followInitTransition = false;
      }
    } else {
      _followDelta.subVectors(amb.position, lastFollowedPos);
      camera.position.add(_followDelta);
      controls.target.add(_followDelta);
      lastFollowedPos.copy(amb.position);
    }
    return;
  }

  if (cameraFocusTarget && cameraFocusPos) {
    const focusAlpha = 1 - Math.exp(-6 * realDt);
    camera.position.lerp(cameraFocusPos, focusAlpha);
    controls.target.lerp(cameraFocusTarget, focusAlpha);
    if (
      camera.position.distanceTo(cameraFocusPos) < 0.3 &&
      controls.target.distanceTo(cameraFocusTarget) < 0.2
    ) {
      camera.position.copy(cameraFocusPos);
      controls.target.copy(cameraFocusTarget);
      cameraFocusPos = null;
      cameraFocusTarget = null;
    }
    return;
  }

  if (cameraResetActive) {
    const dampAlpha = 1 - Math.exp(-6 * realDt);
    camera.position.lerp(DEFAULT_CAM_POS, dampAlpha);
    controls.target.lerp(DEFAULT_CAM_TARGET, dampAlpha);
    if (
      camera.position.distanceTo(DEFAULT_CAM_POS) < 0.25 &&
      controls.target.distanceTo(DEFAULT_CAM_TARGET) < 0.15
    ) {
      camera.position.copy(DEFAULT_CAM_POS);
      controls.target.copy(DEFAULT_CAM_TARGET);
      cameraResetActive = false;
    }
  }
}

// ============================================================================
// 10. إسقاط الإحداثيات ثلاثية الأبعاد على الشاشة لتحريك الملصقات فوق المركبات
// ============================================================================

// تحويل إحداثيات نقطة 3D في المشهد إلى إحداثيات شاشة 2D (بكسل)
function projectToScreen(worldPos, width, height) {
  _projVec.copy(worldPos).project(camera);
  if (_projVec.z > 1) return null;
  return {
    x: (_projVec.x * 0.5 + 0.5) * width,
    y: (-_projVec.y * 0.5 + 0.5) * height
  };
}

function updateProjectedLabels() {
  const width = viewportEl.clientWidth;
  const height = viewportEl.clientHeight;
  if (width === 0 || height === 0) return;

  for (const amb of ambulances) {
    _tmpPos.set(amb.position.x, amb.position.y + 3.0, amb.position.z);
    const screen = projectToScreen(_tmpPos, width, height);
    if (!screen) {
      amb.labelEl.style.display = 'none';
    } else {
      amb.labelEl.style.display = 'block';
      amb.labelEl.style.transform = `translate3d(${screen.x.toFixed(1)}px, ${screen.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  }

  for (const item of staticMapLabels) {
    if (item.isRoad && !showRoadLabels) {
      item.el.classList.add('hidden-label');
      continue;
    }
    if (!item.isRoad && item.hospitalId) {
      const hosp = allHospitals.find((h) => h.id === item.hospitalId);
      if (hosp && !hosp.active) {
        item.el.style.display = 'none';
        continue;
      }
    }
    item.el.classList.remove('hidden-label');
    const screen = projectToScreen(item.pos, width, height);
    if (!screen || screen.x < -60 || screen.x > width + 60 || screen.y < -30 || screen.y > height + 30) {
      item.el.style.display = 'none';
    } else {
      item.el.style.display = 'block';
      item.el.style.transform = `translate3d(${screen.x.toFixed(1)}px, ${screen.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  }

  for (const inc of incidents) {
    if (!inc.labelEl) continue;
    _tmpPos.set(inc.position.x, inc.position.y + 7.2, inc.position.z);
    const screen = projectToScreen(_tmpPos, width, height);
    if (!screen) {
      inc.labelEl.style.display = 'none';
    } else {
      inc.labelEl.style.display = 'block';
      inc.labelEl.style.transform = `translate3d(${screen.x.toFixed(1)}px, ${screen.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  }
}

// ============================================================================
// 11. ربط عناصر لوحة التحكم وتحديث الجداول والإحصائيات الحية
// ============================================================================

// تخزين مراجع عناصر واجهة المستخدم لتجنب البحث المتكرر في الـ DOM
const ui = {
  viewTitle: document.getElementById('view-title'),
  simStateText: document.getElementById('sim-state-text'),
  simClock: document.getElementById('sim-clock'),
  sidebarSimClock: document.getElementById('sidebar-sim-clock'),
  statsStrip: document.getElementById('stats-strip'),
  contentSplit: document.getElementById('content-split'),
  btnStart: document.getElementById('btn-start'),
  btnPause: document.getElementById('btn-pause'),
  btnReset: document.getElementById('btn-reset'),
  btnGenerate: document.getElementById('btn-generate'),
  incidentComposer: document.getElementById('incident-composer'),
  btnCloseComposer: document.getElementById('btn-close-composer'),
  inputInjuredCount: document.getElementById('input-injured-count'),
  inputInjuryType: document.getElementById('input-injury-type'),
  inputLocation: document.getElementById('input-location'),
  compSevButtons: document.querySelectorAll('.comp-sev-btn'),
  btnDispatchCustom: document.getElementById('btn-dispatch-custom'),
  btnDispatchRandom: document.getElementById('btn-dispatch-random'),
  btnBusyWave: document.getElementById('btn-busy-wave'),
  btnResetCamera: document.getElementById('btn-reset-camera'),
  btnThemeToggle: document.getElementById('btn-theme-toggle'),
  btnToggleLabels: document.getElementById('btn-toggle-labels'),
  btnPlaceMode: document.getElementById('btn-place-mode'),
  placeSeverityGroup: document.getElementById('place-severity-group'),
  mapInjuredCount: document.getElementById('map-injured-count'),
  mapInjuryType: document.getElementById('map-injury-type'),
  sevButtons: document.querySelectorAll('.sev-btn'),
  strategyButtons: document.querySelectorAll('.strategy-btn'),
  speedButtons: document.querySelectorAll('.speed-btn'),
  navButtons: document.querySelectorAll('.nav-btn'),
  followBanner: document.getElementById('follow-banner'),
  followBannerText: document.getElementById('follow-banner-text'),
  btnExitFollow: document.getElementById('btn-exit-follow'),
  btnMapZoomIn: document.getElementById('btn-map-zoom-in'),
  btnMapZoomOut: document.getElementById('btn-map-zoom-out'),
  btnMapCenter: document.getElementById('btn-map-center'),
  mapHospFocusCard: document.getElementById('map-hospital-focus-card'),
  mapHospName: document.getElementById('map-hosp-name'),
  mapHospArea: document.getElementById('map-hosp-area'),
  mapHospStatus: document.getElementById('map-hosp-status'),
  mapHospBeds: document.getElementById('map-hosp-beds'),
  mapHospLoad: document.getElementById('map-hosp-load'),
  mapHospReceived: document.getElementById('map-hosp-received'),
  btnMapHospPrev: document.getElementById('btn-map-hosp-prev'),
  btnMapHospNext: document.getElementById('btn-map-hosp-next'),
  btnMapHospFocus: document.getElementById('btn-map-hosp-focus'),
  inspectorPanel: document.getElementById('inspector-panel'),
  inspectorViews: document.querySelectorAll('.inspector-view'),

  statTotal: document.getElementById('stat-total'),
  statActiveIncNote: document.getElementById('stat-active-inc-note'),
  statPatients: document.getElementById('stat-patients'),
  statActiveAmb: document.getElementById('stat-active-amb'),
  statAvailAmb: document.getElementById('stat-avail-amb'),
  statCritical: document.getElementById('stat-critical'),
  statCompleted: document.getElementById('stat-completed'),
  statWaiting: document.getElementById('stat-waiting'),
  queueBanner: document.getElementById('queue-banner'),
  queueBannerCount: document.getElementById('queue-banner-count'),

  cmdDonutWrap: document.getElementById('cmd-donut-wrap'),
  cmdCntCrit: document.getElementById('cmd-cnt-crit'),
  cmdCntUrg: document.getElementById('cmd-cnt-urg'),
  cmdCntNorm: document.getElementById('cmd-cnt-norm'),
  cmdEventFeed: document.getElementById('cmd-event-feed'),

  ambulanceList: document.getElementById('ambulance-list'),
  ambulanceListFull: document.getElementById('ambulance-list-full'),
  incidentList: document.getElementById('incident-list'),
  activeIncidentCount: document.getElementById('active-incident-count'),
  hospitalList: document.getElementById('hospital-list'),
  hospTriageBars: document.getElementById('hosp-triage-bars'),
  hospLoadChart: document.getElementById('hosp-load-chart'),

  resTotal: document.getElementById('res-total'),
  resPatients: document.getElementById('res-patients'),
  resCompleted: document.getElementById('res-completed'),
  resAvgResponse: document.getElementById('res-avg-response'),
  resUtilization: document.getElementById('res-utilization'),
  resultsTrendSvg: document.getElementById('results-trend-svg'),
  resultsHospSvg: document.getElementById('results-hosp-svg'),
  resCritical: document.getElementById('res-critical'),
  resUrgent: document.getElementById('res-urgent'),
  resNormal: document.getElementById('res-normal'),
  barCritical: document.getElementById('bar-critical'),
  barUrgent: document.getElementById('bar-urgent'),
  barNormal: document.getElementById('bar-normal'),
  resHospitalRows: document.getElementById('res-hospital-rows'),
  missionLog: document.getElementById('mission-log'),

  cmpFifoAvg: document.getElementById('cmp-fifo-avg'),
  cmpFifoCrit: document.getElementById('cmp-fifo-crit'),
  cmpFifoCount: document.getElementById('cmp-fifo-count'),
  cmpSmartAvg: document.getElementById('cmp-smart-avg'),
  cmpSmartCrit: document.getElementById('cmp-smart-crit'),
  cmpSmartCount: document.getElementById('cmp-smart-count'),
  cmpGainNote: document.getElementById('cmp-gain-note'),
  btnClearCompare: document.getElementById('btn-clear-compare'),

  // عناصر حقول إدخال عدد سيارات الإسعاف والمستشفيات ومقارنة التوسع
  ambFleetBadge: document.getElementById('amb-fleet-badge'),
  inputAmbulanceCount: document.getElementById('input-ambulance-count'),
  btnApplyAmbulances: document.getElementById('btn-apply-ambulances'),
  hospCountBadge: document.getElementById('hosp-count-badge'),
  inputHospitalCount: document.getElementById('input-hospital-count'),
  inputHospitalBeds: document.getElementById('input-hospital-beds'),
  btnApplyHospitals: document.getElementById('btn-apply-hospitals'),
  openResultsLinks: document.querySelectorAll('.js-open-results'),
  scmpBeforeSetup: document.getElementById('scmp-before-setup'),
  scmpBeforeResp: document.getElementById('scmp-before-resp'),
  scmpBeforeMiss: document.getElementById('scmp-before-miss'),
  scmpBeforeCount: document.getElementById('scmp-before-count'),
  scmpAfterSetup: document.getElementById('scmp-after-setup'),
  scmpAfterResp: document.getElementById('scmp-after-resp'),
  scmpAfterMiss: document.getElementById('scmp-after-miss'),
  scmpAfterCount: document.getElementById('scmp-after-count'),
  scmpGainNote: document.getElementById('scmp-gain-note'),
  btnClearScaleCompare: document.getElementById('btn-clear-scale-compare'),

  // عناصر نافذة الدليل التفاعلي للعرض التقديمي (Presentation Tour Modal)
  btnOpenTour: document.getElementById('btn-open-tour'),
  tourModal: document.getElementById('tour-modal'),
  btnCloseTour: document.getElementById('btn-close-tour'),
  tourCounter: document.getElementById('tour-counter'),
  tourLangButtons: document.querySelectorAll('.tour-lang-btn'),
  tourStepsBar: document.getElementById('tour-steps-bar'),
  tourTitleEn: document.getElementById('tour-slide-title-en'),
  tourTitleAr: document.getElementById('tour-slide-title-ar'),
  tourColumns: document.getElementById('tour-columns'),
  tourCardEn: document.getElementById('tour-card-en'),
  tourCardAr: document.getElementById('tour-card-ar'),
  tourSummaryEn: document.getElementById('tour-summary-en'),
  tourSummaryAr: document.getElementById('tour-summary-ar'),
  tourPointsEn: document.getElementById('tour-points-en'),
  tourPointsAr: document.getElementById('tour-points-ar'),
  tourActionBar: document.getElementById('tour-action-bar'),
  tourActionDesc: document.getElementById('tour-action-desc'),
  btnTourAction: document.getElementById('btn-tour-action'),
  btnTourPrev: document.getElementById('btn-tour-prev'),
  btnTourNext: document.getElementById('btn-tour-next')
};

// Populate whole-map location dropdown (Ring Road + Cairo/Giza Interior Axes) in Incident Composer
const ringGroupEl = document.createElement('optgroup');
ringGroupEl.label = 'Cairo Ring Road Interchanges · تقاطعات الدائري';
ringNodes.forEach((loc) => {
  const opt = document.createElement('option');
  opt.value = loc.id;
  opt.textContent = `${loc.nameEn} · ${loc.nameAr}`;
  ringGroupEl.appendChild(opt);
});
ui.inputLocation.appendChild(ringGroupEl);

const interiorGroupEl = document.createElement('optgroup');
interiorGroupEl.label = 'Cairo & Giza Interior Axes · المحاور الداخلية';
arterialRoadSegments.forEach((seg) => {
  const opt = document.createElement('option');
  opt.value = seg.id;
  opt.textContent = `${seg.nameEn} · ${seg.nameAr}`;
  interiorGroupEl.appendChild(opt);
});
ui.inputLocation.appendChild(interiorGroupEl);

function formatSimClock(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function syncAmbulanceListContainer(containerEl) {
  if (!containerEl) return;
  const sig = ambulances.map((a) => a.id).join('|');
  if (containerEl.dataset.ambSig !== sig) {
    containerEl.dataset.ambSig = sig;
    containerEl.innerHTML = ambulances
      .map(
        (amb) => `
      <div class="amb-card" data-amb-card="${amb.id}">
        <div class="amb-card-head">
          <span class="amb-name">${amb.labelTitle}</span>
          <div class="amb-head-actions">
            <button type="button" class="follow-btn" data-amb-id="${amb.id}">Follow</button>
            <span class="amb-class-text"></span>
          </div>
        </div>
        <div class="amb-grid">
          <span class="amb-key">Location</span>
          <span class="amb-val" data-field="loc"></span>
          <span class="amb-key">Destination</span>
          <span class="amb-val" data-field="dest"></span>
          <span class="amb-key">Status</span>
          <span class="amb-val" data-field="status"></span>
        </div>
      </div>`
      )
      .join('');
  }

  for (const amb of ambulances) {
    const card = containerEl.querySelector(`[data-amb-card="${amb.id}"]`);
    if (!card) continue;
    const isFollowing = followedAmbulanceId === amb.id;
    card.classList.toggle('following', isFollowing);

    const followBtn = card.querySelector('.follow-btn');
    if (followBtn) {
      followBtn.classList.toggle('active', isFollowing);
      followBtn.textContent = isFollowing ? 'Tracking' : 'Follow';
    }

    const clsSpan = card.querySelector('.amb-class-text');
    if (clsSpan) {
      clsSpan.className = `amb-class-text ${amb.classification}`;
      clsSpan.textContent = amb.classification;
    }

    const locEl = card.querySelector('[data-field="loc"]');
    if (locEl && locEl.textContent !== amb.currentLocationText) {
      locEl.textContent = amb.currentLocationText;
      locEl.title = amb.currentLocationText;
    }

    const destEl = card.querySelector('[data-field="dest"]');
    if (destEl && destEl.textContent !== amb.destinationText) {
      destEl.textContent = amb.destinationText;
      destEl.title = amb.destinationText;
    }

    const statusEl = card.querySelector('[data-field="status"]');
    if (statusEl && statusEl.textContent !== amb.vehicleStatus) {
      statusEl.textContent = amb.vehicleStatus;
    }
  }
}

function getHospitalStatus(hosp) {
  if (hosp.availableCapacity === 0) return { label: 'At Capacity', cls: 'hosp-status-full' };
  if (hosp.availableCapacity <= 3) return { label: 'Busy', cls: 'hosp-status-busy' };
  return { label: 'Operational', cls: 'hosp-status-ok' };
}

// تحديث لوحة مقارنة زمن الاستجابة بين التوجيه التقليدي والتوجيه الذكي
function refreshComparisonUI() {
  const f = comparisonStats.fifo;
  const s = comparisonStats.smart;

  ui.cmpFifoAvg.textContent = f.count > 0 ? `${(f.totalTime / f.count).toFixed(1)}s` : '--';
  ui.cmpFifoCrit.textContent = f.criticalCount > 0 ? `${(f.criticalTime / f.criticalCount).toFixed(1)}s` : '--';
  ui.cmpFifoCount.textContent = String(f.count);

  ui.cmpSmartAvg.textContent = s.count > 0 ? `${(s.totalTime / s.count).toFixed(1)}s` : '--';
  ui.cmpSmartCrit.textContent = s.criticalCount > 0 ? `${(s.criticalTime / s.criticalCount).toFixed(1)}s` : '--';
  ui.cmpSmartCount.textContent = String(s.count);

  if (f.criticalCount > 0 && s.criticalCount > 0) {
    const fCrit = f.criticalTime / f.criticalCount;
    const sCrit = s.criticalTime / s.criticalCount;
    const diffPct = Math.round(((fCrit - sCrit) / fCrit) * 100);
    if (diffPct > 0) {
      ui.cmpGainNote.textContent = `Smart Priority responded ${diffPct}% faster on Critical cases (${sCrit.toFixed(1)}s vs ${fCrit.toFixed(1)}s).`;
      ui.cmpGainNote.className = 'compare-gain positive';
    } else if (diffPct < 0) {
      ui.cmpGainNote.textContent = `Current sample shows ${Math.abs(diffPct)}% variance (${sCrit.toFixed(1)}s vs ${fCrit.toFixed(1)}s). Test with Busy Wave.`;
      ui.cmpGainNote.className = 'compare-gain';
    } else {
      ui.cmpGainNote.textContent = `Critical response times currently matched (${sCrit.toFixed(1)}s).`;
      ui.cmpGainNote.className = 'compare-gain';
    }
  } else {
    ui.cmpGainNote.textContent = 'Run events in both Standard FIFO and Smart Priority modes to compare critical response time.';
    ui.cmpGainNote.className = 'compare-gain';
  }
}

// تحديث لوحة مقارنة الزمن قبل وبعد زيادة عدد المستشفيات وسيارات الإسعاف
function refreshScaleComparisonUI() {
  const b = scaleComparisonStats.before;
  const a = scaleComparisonStats.after;

  ui.scmpBeforeSetup.textContent = b.configLabel;
  ui.scmpBeforeResp.textContent =
    b.responseCount > 0 ? `${(b.responseTime / b.responseCount).toFixed(1)}s` : '--';
  ui.scmpBeforeMiss.textContent =
    b.missionCount > 0 ? `${(b.missionTime / b.missionCount).toFixed(1)}s` : '--';
  ui.scmpBeforeCount.textContent = String(b.missionCount);

  ui.scmpAfterSetup.textContent = a.configLabel;
  ui.scmpAfterResp.textContent =
    a.responseCount > 0 ? `${(a.responseTime / a.responseCount).toFixed(1)}s` : '--';
  ui.scmpAfterMiss.textContent =
    a.missionCount > 0 ? `${(a.missionTime / a.missionCount).toFixed(1)}s` : '--';
  ui.scmpAfterCount.textContent = String(a.missionCount);

  if (b.missionCount > 0 && a.missionCount > 0) {
    const bMiss = b.missionTime / b.missionCount;
    const aMiss = a.missionTime / a.missionCount;
    const bResp = b.responseCount > 0 ? b.responseTime / b.responseCount : 0;
    const aResp = a.responseCount > 0 ? a.responseTime / a.responseCount : 0;
    const missGainPct = Math.round(((bMiss - aMiss) / bMiss) * 100);
    const respGainPct = bResp > 0 ? Math.round(((bResp - aResp) / bResp) * 100) : 0;

    if (missGainPct > 0 || respGainPct > 0) {
      ui.scmpGainNote.textContent = `Scaling reduced Total Mission Time by ${missGainPct}% (${aMiss.toFixed(1)}s vs ${bMiss.toFixed(1)}s) and Response Time by ${respGainPct}% (${aResp.toFixed(1)}s vs ${bResp.toFixed(1)}s).`;
      ui.scmpGainNote.className = 'compare-gain positive';
    } else {
      ui.scmpGainNote.textContent = `Baseline: ${bMiss.toFixed(1)}s total · Scaled: ${aMiss.toFixed(1)}s total. Try Busy Wave (6) to see larger queue reductions.`;
      ui.scmpGainNote.className = 'compare-gain';
    }
  } else {
    ui.scmpGainNote.textContent = 'Run incidents at Baseline (4 Amb, 3 Hosp), then increase Ambulances or Hospitals to compare times.';
    ui.scmpGainNote.className = 'compare-gain';
  }
}

let currentSection = 'command';
let mapFocusedHospitalIndex = 0;

function isDarkTheme() {
  return document.documentElement.dataset.theme === 'dark';
}

function applyTheme(themeName) {
  const isDark = themeName !== 'light';
  const resolved = isDark ? 'dark' : 'light';
  document.documentElement.dataset.theme = resolved;
  try {
    localStorage.setItem('najda_theme', resolved);
  } catch {
    // Ignore storage errors inside restricted frames
  }

  if (ui.btnThemeToggle) {
    const labelEl = ui.btnThemeToggle.querySelector('#theme-toggle-label');
    const sunEl = ui.btnThemeToggle.querySelector('.theme-icon-sun');
    const moonEl = ui.btnThemeToggle.querySelector('.theme-icon-moon');
    if (labelEl) labelEl.textContent = isDark ? 'Light Mode' : 'Dark Mode';
    else ui.btnThemeToggle.textContent = isDark ? 'Light Mode' : 'Dark Mode';
    if (sunEl) sunEl.classList.toggle('hidden', !isDark);
    if (moonEl) moonEl.classList.toggle('hidden', isDark);
  }

  const skyHex = isDark ? 0x0b1526 : 0xe8eff7;
  scene.background.setHex(skyHex);
  scene.fog.color.setHex(skyHex);
  scene.fog.density = isDark ? 0.0022 : 0.0014;

  hemiLight.color.setHex(isDark ? 0x93c5fd : 0xffffff);
  hemiLight.groundColor.setHex(isDark ? 0x3f372d : 0xcbd5e1);
  hemiLight.intensity = isDark ? 0.95 : 1.25;

  sunLight.color.setHex(isDark ? 0xfff1d6 : 0xfffbeb);
  sunLight.intensity = isDark ? 1.65 : 1.85;
  rimLight.color.setHex(isDark ? 0x60a5fa : 0x93c5fd);
  rimLight.intensity = isDark ? 0.55 : 0.45;

  if (sceneThemeRefs.groundMat) sceneThemeRefs.groundMat.color.setHex(isDark ? 0x1a2232 : 0xe2e8f0);
  if (sceneThemeRefs.desertMat) sceneThemeRefs.desertMat.color.setHex(isDark ? 0x262421 : 0xefe6d5);
  if (sceneThemeRefs.cityDiskMat) sceneThemeRefs.cityDiskMat.color.setHex(isDark ? 0x162033 : 0xedf2f7);
  if (sceneThemeRefs.nileMat) {
    sceneThemeRefs.nileMat.color.setHex(isDark ? 0x0f3b66 : 0x3b82f6);
    sceneThemeRefs.nileMat.metalness = isDark ? 0.65 : 0.35;
  }
  if (sceneThemeRefs.bankMat) sceneThemeRefs.bankMat.color.setHex(isDark ? 0x1e4631 : 0x86efac);
  if (sceneThemeRefs.pyramidMat) sceneThemeRefs.pyramidMat.color.setHex(isDark ? 0x8b7355 : 0xd9b98b);

  if (sceneThemeRefs.roadMat) sceneThemeRefs.roadMat.color.setHex(isDark ? 0x263144 : 0x334155);
  if (sceneThemeRefs.arterialMat) sceneThemeRefs.arterialMat.color.setHex(isDark ? 0x2d3a50 : 0x475569);
  if (sceneThemeRefs.medianMat) sceneThemeRefs.medianMat.color.setHex(isDark ? 0x64748b : 0x94a3b8);
  if (sceneThemeRefs.pierMat) sceneThemeRefs.pierMat.color.setHex(isDark ? 0x475569 : 0x94a3b8);
  if (sceneThemeRefs.roofMat) sceneThemeRefs.roofMat.color.setHex(isDark ? 0x334155 : 0x94a3b8);

  if (sceneThemeRefs.lampMat) {
    sceneThemeRefs.lampMat.color.setHex(isDark ? 0xfef3c7 : 0xf8fafc);
    sceneThemeRefs.lampMat.emissive.setHex(isDark ? 0xf59e0b : 0xfef3c7);
    sceneThemeRefs.lampMat.emissiveIntensity = isDark ? 1.5 : 0.35;
  }

  sceneThemeRefs.padMats.forEach((mat) => {
    mat.color.setHex(isDark ? 0x334155 : 0x94a3b8);
  });

  if (sceneThemeRefs.bldgInst && sceneThemeRefs.buildingCandidates.length > 0) {
    const tones = isDark
      ? [0x8c7b6b, 0x73685c, 0x5c6678, 0x9b8977, 0x4b5568]
      : [0xf8fafc, 0xe2e8f0, 0xcbd5e1, 0xdbeafe, 0xe7e5e4];
    const tmpColor = new THREE.Color();
    sceneThemeRefs.buildingCandidates.forEach((b, i) => {
      const hex = tones[Math.floor(b.tone * tones.length)];
      tmpColor.setHex(hex);
      sceneThemeRefs.bldgInst.setColorAt(i, tmpColor);
    });
    if (sceneThemeRefs.bldgInst.instanceColor) {
      sceneThemeRefs.bldgInst.instanceColor.needsUpdate = true;
    }
  }

  renderIncidentDonut();
  const activeHospitals = getActiveHospitals();
  renderHospitalCharts(activeHospitals);
  renderResultsCharts(activeHospitals);
}

function renderIncidentDonut() {
  const crit = simStats.criticalCases;
  const urg = simStats.urgentCases;
  const norm = simStats.normalCases;
  const total = crit + urg + norm;
  const dark = isDarkTheme();
  const trackStroke = dark ? '#1e3252' : '#e2e8f0';
  const textMain = dark ? '#f8fafc' : '#0f172a';
  const textSub = dark ? '#94a3b8' : '#64748b';

  const pctCrit = total > 0 ? Math.round((crit / total) * 100) : 0;
  const pctUrg = total > 0 ? Math.round((urg / total) * 100) : 0;
  const pctNorm = total > 0 ? Math.round((norm / total) * 100) : 0;

  if (ui.cmdCntCrit) ui.cmdCntCrit.textContent = `${crit} (${pctCrit}%)`;
  if (ui.cmdCntUrg) ui.cmdCntUrg.textContent = `${urg} (${pctUrg}%)`;
  if (ui.cmdCntNorm) ui.cmdCntNorm.textContent = `${norm} (${pctNorm}%)`;
  if (!ui.cmdDonutWrap) return;

  const r = 42;
  const circ = 2 * Math.PI * r;
  let arcsSvg = `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${trackStroke}" stroke-width="14" />`;

  if (total > 0) {
    const segs = [
      { val: crit, color: '#ef4444' },
      { val: urg, color: '#f97316' },
      { val: norm, color: '#22c55e' }
    ];
    let offset = 0;
    segs.forEach((s) => {
      if (s.val <= 0) return;
      const len = (s.val / total) * circ;
      arcsSvg += `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${s.color}" stroke-width="14" stroke-dasharray="${len.toFixed(2)} ${(circ - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 60 60)" />`;
      offset += len;
    });
  }

  ui.cmdDonutWrap.innerHTML = `
    <svg viewBox="0 0 120 120" aria-hidden="true">
      ${arcsSvg}
      <text x="60" y="57" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="18" font-weight="700" fill="${textMain}">${total}</text>
      <text x="60" y="72" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="10" font-weight="600" fill="${textSub}">Total</text>
    </svg>
  `;
}

function renderCommandEventFeed() {
  if (!ui.cmdEventFeed) return;
  if (liveEventFeed.length === 0) {
    ui.cmdEventFeed.innerHTML = `<div class="empty-note">Start the simulation or generate an incident to stream live events.</div>`;
    return;
  }
  ui.cmdEventFeed.innerHTML = liveEventFeed
    .slice(0, 5)
    .map(
      (ev) => `
      <div class="event-feed-item">
        <span class="event-feed-dot ${ev.kind}"></span>
        <span class="event-feed-time mono-num">${ev.time}</span>
        <span class="event-feed-text">${escapeHtml(ev.text)}</span>
      </div>`
    )
    .join('');
}

function renderHospitalCharts(activeHospitals) {
  const dark = isDarkTheme();
  const gridStroke = dark ? '#1e3252' : '#e2e8f0';
  const axisStroke = dark ? '#2d4772' : '#cbd5e1';
  const valText = dark ? '#f8fafc' : '#334155';
  const labelText = dark ? '#94a3b8' : '#64748b';

  if (ui.hospTriageBars) {
    const crit = simStats.criticalCases;
    const urg = simStats.urgentCases;
    const norm = simStats.normalCases;
    const maxVal = Math.max(1, crit, urg, norm);
    ui.hospTriageBars.innerHTML = `
      <div class="triage-row">
        <span class="triage-name"><i class="swatch swatch-critical"></i> Critical</span>
        <div class="triage-track"><div class="triage-fill crit" style="width:${((crit / maxVal) * 100).toFixed(1)}%"></div></div>
        <span class="triage-val mono-num">${crit}</span>
      </div>
      <div class="triage-row">
        <span class="triage-name"><i class="swatch swatch-urgent"></i> Urgent</span>
        <div class="triage-track"><div class="triage-fill urg" style="width:${((urg / maxVal) * 100).toFixed(1)}%"></div></div>
        <span class="triage-val mono-num">${urg}</span>
      </div>
      <div class="triage-row">
        <span class="triage-name"><i class="swatch swatch-normal"></i> Normal</span>
        <div class="triage-track"><div class="triage-fill norm" style="width:${((norm / maxVal) * 100).toFixed(1)}%"></div></div>
        <span class="triage-val mono-num">${norm}</span>
      </div>
    `;
  }

  if (ui.hospLoadChart) {
    const w = 420;
    const h = 165;
    const padL = 34;
    const padB = 34;
    const padT = 16;
    const plotW = w - padL - 14;
    const plotH = h - padT - padB;
    const n = Math.max(1, activeHospitals.length);
    const slotW = plotW / n;
    const barW = Math.min(34, slotW * 0.56);

    let bars = '';
    activeHospitals.forEach((hosp, idx) => {
      const occPct = hosp.maxCapacity > 0
        ? Math.round(((hosp.maxCapacity - hosp.availableCapacity) / hosp.maxCapacity) * 100)
        : 0;
      const barH = Math.max(3, (occPct / 100) * plotH);
      const x = padL + idx * slotW + (slotW - barW) * 0.5;
      const y = padT + (plotH - barH);
      const fill = occPct >= 85 ? '#ef4444' : occPct >= 60 ? '#f97316' : '#3b82f6';
      const shortName = hosp.nameEn.replace(' Hospital', '').slice(0, 10);
      bars += `
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="4" fill="${fill}" />
        <text x="${(x + barW * 0.5).toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.5" font-weight="600" fill="${valText}">${occPct}%</text>
        <text x="${(x + barW * 0.5).toFixed(1)}" y="${h - 14}" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="9.5" font-weight="600" fill="${labelText}">${escapeHtml(shortName)}</text>
      `;
    });

    ui.hospLoadChart.innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" aria-label="Hospital Occupancy Chart">
        <line x1="${padL}" y1="${padT}" x2="${w - 10}" y2="${padT}" stroke="${gridStroke}" stroke-dasharray="3 3" />
        <line x1="${padL}" y1="${padT + plotH * 0.5}" x2="${w - 10}" y2="${padT + plotH * 0.5}" stroke="${gridStroke}" stroke-dasharray="3 3" />
        <line x1="${padL}" y1="${padT + plotH}" x2="${w - 10}" y2="${padT + plotH}" stroke="${axisStroke}" />
        <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="9" fill="${labelText}">100%</text>
        <text x="${padL - 6}" y="${padT + plotH * 0.5 + 3}" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="9" fill="${labelText}">50%</text>
        <text x="${padL - 6}" y="${padT + plotH + 3}" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="9" fill="${labelText}">0%</text>
        ${bars}
      </svg>
    `;
  }
}

function renderResultsCharts(activeHospitals) {
  const dark = isDarkTheme();
  const gridStroke = dark ? '#1e3252' : '#e2e8f0';
  const axisStroke = dark ? '#2d4772' : '#cbd5e1';
  const valText = dark ? '#f8fafc' : '#0f172a';
  const legendText = dark ? '#cbd5e1' : '#334155';
  const labelText = dark ? '#94a3b8' : '#64748b';
  const dotBg = dark ? '#0f1b2e' : '#ffffff';

  if (ui.resultsTrendSvg) {
    const w = 480;
    const h = 175;
    const padL = 36;
    const padR = 16;
    const padT = 20;
    const padB = 30;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const smartPts = responseHistory.filter((p) => p.mode === 'smart');
    const fifoPts = responseHistory.filter((p) => p.mode === 'fifo');
    const maxSec = Math.max(12, ...responseHistory.map((p) => p.val));

    const buildSeriesSvg = (pts, stroke) => {
      if (pts.length === 0) return '';
      const coords = pts.map((p, idx) => {
        const x = pts.length === 1 ? padL + plotW * 0.5 : padL + (idx / (pts.length - 1)) * plotW;
        const y = padT + plotH - (p.val / maxSec) * plotH;
        return { x, y, val: p.val };
      });
      const poly = coords.length > 1
        ? `<polyline fill="none" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="${coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')}" />`
        : '';
      const dots = coords
        .map((c) => `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3.4" fill="${dotBg}" stroke="${stroke}" stroke-width="2" />`)
        .join('');
      return poly + dots;
    };

    const emptyNotice = responseHistory.length === 0
      ? `<text x="${w * 0.5}" y="${padT + plotH * 0.5}" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="11.5" fill="${labelText}">Run incidents to plot live response times (Smart vs. FIFO)</text>`
      : '';

    ui.resultsTrendSvg.innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" aria-label="Response Time Trend">
        <line x1="${padL}" y1="${padT}" x2="${w - padR}" y2="${padT}" stroke="${gridStroke}" stroke-dasharray="3 3" />
        <line x1="${padL}" y1="${padT + plotH * 0.5}" x2="${w - padR}" y2="${padT + plotH * 0.5}" stroke="${gridStroke}" stroke-dasharray="3 3" />
        <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="${axisStroke}" />
        <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="9" fill="${labelText}">${Math.ceil(maxSec)}s</text>
        <text x="${padL - 6}" y="${padT + plotH * 0.5 + 3}" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="9" fill="${labelText}">${Math.round(maxSec * 0.5)}s</text>
        <text x="${padL - 6}" y="${padT + plotH + 3}" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="9" fill="${labelText}">0s</text>
        ${buildSeriesSvg(fifoPts, '#f97316')}
        ${buildSeriesSvg(smartPts, '#3b82f6')}
        ${emptyNotice}
        <circle cx="${padL + 10}" cy="${h - 10}" r="4" fill="#3b82f6" />
        <text x="${padL + 18}" y="${h - 7}" font-family="Plus Jakarta Sans, sans-serif" font-size="10" font-weight="600" fill="${legendText}">Smart Priority</text>
        <circle cx="${padL + 110}" cy="${h - 10}" r="4" fill="#f97316" />
        <text x="${padL + 118}" y="${h - 7}" font-family="Plus Jakarta Sans, sans-serif" font-size="10" font-weight="600" fill="${legendText}">Standard FIFO</text>
      </svg>
    `;
  }

  if (ui.resultsHospSvg) {
    const w = 460;
    const h = 165;
    const padL = 34;
    const padB = 34;
    const padT = 18;
    const plotW = w - padL - 12;
    const plotH = h - padT - padB;
    const maxRec = Math.max(4, ...activeHospitals.map((x) => x.receivedCases));
    const slotW = plotW / Math.max(1, activeHospitals.length);
    const barW = Math.min(28, slotW * 0.52);

    let cols = '';
    activeHospitals.forEach((hosp, idx) => {
      const valH = Math.max(3, (hosp.receivedCases / maxRec) * plotH);
      const x = padL + idx * slotW + (slotW - barW) * 0.5;
      const y = padT + (plotH - valH);
      const shortName = hosp.nameEn.replace(' Hospital', '').slice(0, 10);
      cols += `
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${valH.toFixed(1)}" rx="4" fill="#3b82f6" />
        <text x="${(x + barW * 0.5).toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.5" font-weight="600" fill="${valText}">${hosp.receivedCases}</text>
        <text x="${(x + barW * 0.5).toFixed(1)}" y="${h - 14}" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="9.5" font-weight="600" fill="${labelText}">${escapeHtml(shortName)}</text>
      `;
    });

    ui.resultsHospSvg.innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" aria-label="Hospital Received Cases Bar Chart">
        <line x1="${padL}" y1="${padT}" x2="${w - 10}" y2="${padT}" stroke="${gridStroke}" stroke-dasharray="3 3" />
        <line x1="${padL}" y1="${padT + plotH}" x2="${w - 10}" y2="${padT + plotH}" stroke="${axisStroke}" />
        <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="9" fill="${labelText}">${maxRec}</text>
        <text x="${padL - 6}" y="${padT + plotH + 3}" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="9" fill="${labelText}">0</text>
        ${cols}
      </svg>
    `;
  }
}

function refreshMapHospitalFocusCard(activeHospitals) {
  if (!ui.mapHospFocusCard || activeHospitals.length === 0) return;
  if (mapFocusedHospitalIndex >= activeHospitals.length) mapFocusedHospitalIndex = 0;
  if (mapFocusedHospitalIndex < 0) mapFocusedHospitalIndex = activeHospitals.length - 1;

  const h = activeHospitals[mapFocusedHospitalIndex];
  const st = getHospitalStatus(h);
  const loadPct = h.maxCapacity > 0
    ? Math.round(((h.maxCapacity - h.availableCapacity) / h.maxCapacity) * 100)
    : 0;

  ui.mapHospName.textContent = h.nameEn;
  ui.mapHospArea.textContent = `${h.area} · ${h.nameAr}`;
  ui.mapHospBeds.textContent = `${h.availableCapacity} / ${h.maxCapacity}`;
  ui.mapHospLoad.textContent = `${loadPct}%`;
  ui.mapHospReceived.textContent = String(h.receivedCases);

  ui.mapHospStatus.textContent = st.label === 'At Capacity' ? 'Full' : st.label === 'Busy' ? 'Busy' : 'Normal';
  ui.mapHospStatus.className = `status-pill ${
    st.cls === 'hosp-status-full' ? 'status-full' : st.cls === 'hosp-status-busy' ? 'status-busy' : 'status-normal'
  }`;
}

// تحديث جميع أرقام وبطاقات لوحة القيادة (الإحصائيات، السيارات، الحوادث، المستشفيات، والنتائج)
function refreshDashboardUI() {
  const activeAmbs = ambulances.filter((a) => a.state !== 'available' && a.state !== 'returning').length;
  const availAmbs = ambulances.length - activeAmbs;
  const activeHospitals = getActiveHospitals();

  ui.ambFleetBadge.textContent = `${ambulances.length} Units`;
  ui.hospCountBadge.textContent = `${activeHospitals.length} Active Centers`;

  ui.statTotal.textContent = String(simStats.totalIncidents);
  if (ui.statActiveIncNote) ui.statActiveIncNote.textContent = String(incidents.length);
  ui.statPatients.textContent = String(simStats.totalPatients);
  ui.statActiveAmb.textContent = String(activeAmbs);
  ui.statAvailAmb.textContent = String(availAmbs);
  ui.statCritical.textContent = String(simStats.criticalCases);
  ui.statCompleted.textContent = String(simStats.completedMissions);
  ui.statWaiting.textContent = String(waitingQueue.length);

  if (waitingQueue.length > 0) {
    ui.queueBanner.classList.remove('hidden');
    ui.queueBannerCount.textContent = String(waitingQueue.length);
  } else {
    ui.queueBanner.classList.add('hidden');
  }

  const formattedTime = formatSimClock(simTime);
  ui.simClock.textContent = formattedTime;
  if (ui.sidebarSimClock) ui.sidebarSimClock.textContent = formattedTime;

  syncAmbulanceListContainer(ui.ambulanceList);
  syncAmbulanceListContainer(ui.ambulanceListFull);

  ui.activeIncidentCount.textContent = `${incidents.length} active`;
  if (incidents.length === 0) {
    ui.incidentList.innerHTML = `<div class="empty-note">No active incidents. Use Generate Emergency or click any road on the map.</div>`;
  } else {
    ui.incidentList.innerHTML = incidents
      .map((inc) => {
        const queuedCount = inc.slots.filter((s) => waitingQueue.includes(s)).length;
        const enRouteCount = inc.slots.filter((s) => s.assignedAmbulanceId !== null && !s.status.startsWith('Delivered')).length;
        return `
      <div class="incident-row">
        <div class="incident-row-top">
          <span class="incident-id">${inc.id} · ${inc.totalPatients} Injured</span>
          <span class="amb-class-text ${inc.classification}">${inc.classification}</span>
        </div>
        <div class="incident-meta">${escapeHtml(inc.injuryType)}</div>
        <div class="incident-loc">${inc.locationName}</div>
        <div class="incident-status">${inc.deliveredPatients}/${inc.totalPatients} delivered · ${enRouteCount} active · ${queuedCount} queued</div>
      </div>`;
      })
      .join('');
  }

  const hospSig = activeHospitals.map((h) => h.id).join('|');
  if (ui.hospitalList.dataset.hospSig !== hospSig) {
    ui.hospitalList.dataset.hospSig = hospSig;
    ui.hospitalList.innerHTML = activeHospitals
      .map(
        (h, idx) => `
      <div class="hosp-card" data-hosp-card="${h.id}">
        <div class="hosp-card-top">
          <div class="hosp-card-brand">
            <span class="hosp-card-badge">H</span>
            <div>
              <div class="hosp-title">${h.nameEn}</div>
              <div class="hosp-ar">${h.nameAr} · ${h.area}</div>
            </div>
          </div>
          <span class="status-pill" data-field="pill"></span>
        </div>
        <div class="hosp-metrics">
          <div>
            <span class="hosp-metric-label">Beds Available</span>
            <span class="hosp-metric-val mono-num" data-field="beds"></span>
          </div>
          <div>
            <span class="hosp-metric-label">Current Load</span>
            <span class="hosp-metric-val mono-num" data-field="load"></span>
          </div>
          <div>
            <span class="hosp-metric-label">Received</span>
            <span class="hosp-metric-val mono-num" data-field="received"></span>
          </div>
        </div>
        <div class="hosp-card-foot">
          <span>Emergency Capacity: <strong class="mono-num" data-field="cap"></strong></span>
          <button type="button" class="text-action-btn js-locate-hosp" data-hosp-idx="${idx}">Locate in 3D →</button>
        </div>
      </div>`
      )
      .join('');
  }

  activeHospitals.forEach((h) => {
    const card = ui.hospitalList.querySelector(`[data-hosp-card="${h.id}"]`);
    if (!card) return;
    const st = getHospitalStatus(h);
    const pillCls =
      st.cls === 'hosp-status-full' ? 'status-full' : st.cls === 'hosp-status-busy' ? 'status-busy' : 'status-normal';
    const loadPct = h.maxCapacity > 0
      ? Math.round(((h.maxCapacity - h.availableCapacity) / h.maxCapacity) * 100)
      : 0;
    const pillEl = card.querySelector('[data-field="pill"]');
    if (pillEl) {
      pillEl.className = `status-pill ${pillCls}`;
      pillEl.textContent = st.label;
    }
    const bedsEl = card.querySelector('[data-field="beds"]');
    if (bedsEl) bedsEl.textContent = `${h.availableCapacity} / ${h.maxCapacity}`;
    const loadEl = card.querySelector('[data-field="load"]');
    if (loadEl) loadEl.textContent = `${loadPct}%`;
    const recEl = card.querySelector('[data-field="received"]');
    if (recEl) recEl.textContent = String(h.receivedCases);
    const capEl = card.querySelector('[data-field="cap"]');
    if (capEl) capEl.textContent = `${h.maxCapacity} beds`;
  });

  ui.resTotal.textContent = String(simStats.totalIncidents);
  ui.resPatients.textContent = String(simStats.totalPatients);
  ui.resCompleted.textContent = String(simStats.completedMissions);
  ui.resCritical.textContent = String(simStats.criticalCases);
  ui.resUrgent.textContent = String(simStats.urgentCases);
  ui.resNormal.textContent = String(simStats.normalCases);

  if (simStats.respondedCount > 0) {
    const avgSec = simStats.totalResponseTime / simStats.respondedCount;
    ui.resAvgResponse.textContent = `${avgSec.toFixed(1)}s`;
  } else {
    ui.resAvgResponse.textContent = '--';
  }

  if (simStats.totalFleetTime > 0.5) {
    const pct = Math.min(100, Math.round((simStats.totalActiveTime / simStats.totalFleetTime) * 100));
    ui.resUtilization.textContent = `${pct}%`;
  } else {
    ui.resUtilization.textContent = '0%';
  }

  const totalCases = Math.max(1, simStats.totalIncidents);
  ui.barCritical.style.width = `${(simStats.criticalCases / totalCases) * 100}%`;
  ui.barUrgent.style.width = `${(simStats.urgentCases / totalCases) * 100}%`;
  ui.barNormal.style.width = `${(simStats.normalCases / totalCases) * 100}%`;

  ui.resHospitalRows.innerHTML = activeHospitals
    .map(
      (h) => `
      <div class="res-hosp-row">
        <span>${h.nameEn}</span>
        <strong class="mono-num">${h.receivedCases} patients</strong>
      </div>`
    )
    .join('');

  if (simStats.missionLog.length === 0) {
    ui.missionLog.innerHTML = `<div class="empty-note">Completed missions and priority preemptions appear here.</div>`;
  } else {
    ui.missionLog.innerHTML = simStats.missionLog
      .map(
        (entry) => `
        <div class="log-entry">
          <span>${escapeHtml(entry.text)}</span>
          <span class="log-time mono-num">${entry.time}</span>
        </div>`
      )
      .join('');
  }

  renderIncidentDonut();
  renderCommandEventFeed();
  renderHospitalCharts(activeHospitals);
  renderResultsCharts(activeHospitals);
  refreshMapHospitalFocusCard(activeHospitals);
  refreshComparisonUI();
  refreshScaleComparisonUI();
}

// ============================================================================
// 12. معالجة أحداث الأزرار، نافذة إنشاء الحوادث، والتنقل بين الأقسام
// ============================================================================

const SECTION_TITLES = {
  command: 'Command Center',
  map: 'Live Operations Map',
  ambulances: 'Ambulances',
  hospitals: 'Hospital Network',
  results: 'Simulation & Results'
};

// دالة موحدة للتبديل بين أقسام القائمة الجانبية (تُستخدم عند النقر أو أثناء الجولة التعريفية)
function switchDashboardSection(section) {
  currentSection = section || 'command';
  ui.navButtons.forEach((b) => {
    b.classList.toggle('active', b.dataset.section === currentSection);
  });
  ui.viewTitle.textContent = SECTION_TITLES[currentSection] || 'Command Center';

  if (ui.contentSplit) {
    ui.contentSplit.dataset.view = currentSection;
  }
  if (ui.statsStrip) {
    ui.statsStrip.classList.toggle('hidden', currentSection !== 'command');
  }
  if (ui.mapHospFocusCard) {
    ui.mapHospFocusCard.classList.toggle('hidden', currentSection !== 'map');
  }

  if (currentSection === 'map') {
    ui.inspectorPanel.classList.add('collapsed');
  } else {
    ui.inspectorPanel.classList.remove('collapsed');
    ui.inspectorViews.forEach((v) => v.classList.remove('active'));
    const targetPanel = document.getElementById(`panel-${currentSection}`);
    if (targetPanel) targetPanel.classList.add('active');
  }

  handleResize();
  requestAnimationFrame(handleResize);
}

ui.inspectorPanel.addEventListener('click', (e) => {
  const followBtn = e.target.closest('.follow-btn');
  if (followBtn) {
    const ambId = followBtn.dataset.ambId;
    if (!ambId) return;
    if (followedAmbulanceId === ambId) {
      stopFollowingAmbulance();
    } else {
      if (currentSection !== 'command' && currentSection !== 'map') {
        switchDashboardSection('map');
      }
      startFollowingAmbulance(ambId);
    }
    return;
  }

  const locateBtn = e.target.closest('.js-locate-hosp');
  if (locateBtn) {
    const activeHospitals = getActiveHospitals();
    const idx = Number(locateBtn.dataset.hospIdx) || 0;
    mapFocusedHospitalIndex = idx;
    const targetHosp = activeHospitals[idx];
    switchDashboardSection('map');
    if (targetHosp) focusCameraOnHospital(targetHosp);
  }
});

ui.navButtons.forEach((btn) => {
  if (!btn.dataset.section) return;
  btn.addEventListener('click', () => {
    switchDashboardSection(btn.dataset.section);
  });
});

function updateSimControlButtons() {
  ui.btnStart.disabled = isRunning;
  ui.btnPause.disabled = !isRunning;

  if (isRunning) {
    ui.simStateText.textContent = `Running (${simSpeed}x)`;
    ui.simStateText.className = 'sim-state running';
  } else if (simTime > 0) {
    ui.simStateText.textContent = 'Paused';
    ui.simStateText.className = 'sim-state paused';
  } else {
    ui.simStateText.textContent = 'Ready';
    ui.simStateText.className = 'sim-state';
  }
}

ui.btnStart.addEventListener('click', () => {
  isRunning = true;
  if (incidents.length === 0 && simStats.totalIncidents === 0) {
    createEmergencyIncident();
    autoIncidentCooldown = 6.0;
  }
  updateSimControlButtons();
});

ui.btnPause.addEventListener('click', () => {
  isRunning = false;
  updateSimControlButtons();
});

ui.btnReset.addEventListener('click', () => {
  isRunning = false;
  simTime = 0;
  autoIncidentCooldown = 0.5;
  incidentCounter = 0;

  incidents.forEach((inc) => removeIncidentVisual(inc));
  incidents.length = 0;
  waitingQueue.length = 0;

  simStats.totalIncidents = 0;
  simStats.totalPatients = 0;
  simStats.completedMissions = 0;
  simStats.criticalCases = 0;
  simStats.urgentCases = 0;
  simStats.normalCases = 0;
  simStats.totalResponseTime = 0;
  simStats.respondedCount = 0;
  simStats.totalActiveTime = 0;
  simStats.totalFleetTime = 0;
  simStats.missionLog.length = 0;
  responseHistory.length = 0;
  liveEventFeed.length = 0;

  allHospitals.forEach((h) => {
    h.availableCapacity = h.maxCapacity;
    h.receivedCases = 0;
    h.dischargeTimers.length = 0;
  });

  ambulances.forEach((amb) => {
    const startLoc = locationById[amb.homeNodeId];
    const pose = getRingNodeLanePose(amb.homeNodeId, 1.65);
    amb.currentNodeId = amb.homeNodeId;
    amb.currentLocationText = `${startLoc.nameEn} · ${startLoc.nameAr}`;
    amb.destinationText = 'Standby';
    amb.classification = 'AVAILABLE';
    amb.vehicleStatus = 'Available';
    amb.state = 'available';
    amb.position.copy(pose.pos);
    amb.rotationY = pose.yaw;
    amb.waypoints = [];
    amb.waypointIndex = 0;
    amb.pickupTimer = 0;
    amb.assignedSlot = null;
    amb.assignedHospital = null;
    amb.activeTimeAccum = 0;
    amb.model.mesh.position.copy(amb.position);
    amb.model.mesh.rotation.y = pose.yaw;
    updateAmbulanceAppearance(amb);
  });

  stopFollowingAmbulance();
  updateSimControlButtons();
  refreshDashboardUI();
});

// Toggle Incident Composer Popover
ui.btnGenerate.addEventListener('click', (e) => {
  e.stopPropagation();
  ui.incidentComposer.classList.toggle('hidden');
});

ui.btnCloseComposer.addEventListener('click', () => {
  ui.incidentComposer.classList.add('hidden');
});

document.addEventListener('click', (e) => {
  if (
    !ui.incidentComposer.classList.contains('hidden') &&
    !ui.incidentComposer.contains(e.target) &&
    !ui.btnGenerate.contains(e.target)
  ) {
    ui.incidentComposer.classList.add('hidden');
  }
});

ui.compSevButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    composerSelectedSeverity = btn.dataset.sev || 'CRITICAL';
    ui.compSevButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
  });
});

// Sync injured count & injury type between composer and map toolbar
ui.inputInjuredCount.addEventListener('input', () => {
  ui.mapInjuredCount.value = ui.inputInjuredCount.value;
});
ui.mapInjuredCount.addEventListener('input', () => {
  ui.inputInjuredCount.value = ui.mapInjuredCount.value;
});
ui.inputInjuryType.addEventListener('input', () => {
  ui.mapInjuryType.value = ui.inputInjuryType.value;
});
ui.mapInjuryType.addEventListener('input', () => {
  ui.inputInjuryType.value = ui.mapInjuryType.value;
});

ui.btnDispatchCustom.addEventListener('click', () => {
  const injuredCount = parseInt(ui.inputInjuredCount.value, 10) || 1;
  const injuryType = ui.inputInjuryType.value.trim() || 'Road Collision';
  const locVal = ui.inputLocation.value;

  createEmergencyIncident({
    classification: composerSelectedSeverity,
    injuredCount,
    injuryType,
    locationId: locVal === 'RANDOM' ? null : locVal
  });
  ui.incidentComposer.classList.add('hidden');
});

ui.btnDispatchRandom.addEventListener('click', () => {
  createEmergencyIncident();
  ui.incidentComposer.classList.add('hidden');
});

ui.btnBusyWave.addEventListener('click', () => {
  const wave = ['NORMAL', 'NORMAL', 'URGENT', 'NORMAL', 'URGENT', 'CRITICAL'];
  wave.forEach((sev) =>
    createEmergencyIncident({
      classification: sev,
      injuredCount: 1,
      injuryType: pickRandomInjuryType()
    })
  );
  if (!isRunning) {
    isRunning = true;
    updateSimControlButtons();
  }
});

ui.strategyButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    dispatchMode = btn.dataset.mode === 'fifo' ? 'fifo' : 'smart';
    ui.strategyButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    if (dispatchMode === 'smart' && waitingQueue.length > 1) {
      sortWaitingQueueByPriority();
    }
    refreshDashboardUI();
  });
});

ui.speedButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    simSpeed = Number(btn.dataset.speed) || 1;
    ui.speedButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    updateSimControlButtons();
  });
});

ui.btnResetCamera.addEventListener('click', () => {
  stopFollowingAmbulance();
  cameraFocusTarget = null;
  cameraFocusPos = null;
  cameraResetActive = true;
});

ui.btnExitFollow.addEventListener('click', () => {
  stopFollowingAmbulance();
  cameraFocusTarget = null;
  cameraFocusPos = null;
  cameraResetActive = true;
});

if (ui.btnMapZoomIn) {
  ui.btnMapZoomIn.addEventListener('click', () => zoomCameraByFactor(0.8));
}
if (ui.btnMapZoomOut) {
  ui.btnMapZoomOut.addEventListener('click', () => zoomCameraByFactor(1.25));
}
if (ui.btnMapCenter) {
  ui.btnMapCenter.addEventListener('click', () => {
    stopFollowingAmbulance();
    cameraFocusTarget = null;
    cameraFocusPos = null;
    cameraResetActive = true;
  });
}

if (ui.btnMapHospPrev) {
  ui.btnMapHospPrev.addEventListener('click', () => {
    const active = getActiveHospitals();
    if (active.length === 0) return;
    mapFocusedHospitalIndex = (mapFocusedHospitalIndex - 1 + active.length) % active.length;
    refreshMapHospitalFocusCard(active);
  });
}
if (ui.btnMapHospNext) {
  ui.btnMapHospNext.addEventListener('click', () => {
    const active = getActiveHospitals();
    if (active.length === 0) return;
    mapFocusedHospitalIndex = (mapFocusedHospitalIndex + 1) % active.length;
    refreshMapHospitalFocusCard(active);
  });
}
if (ui.btnMapHospFocus) {
  ui.btnMapHospFocus.addEventListener('click', () => {
    const active = getActiveHospitals();
    const hosp = active[mapFocusedHospitalIndex];
    if (hosp) focusCameraOnHospital(hosp);
  });
}

ui.btnToggleLabels.addEventListener('click', () => {
  showRoadLabels = !showRoadLabels;
  ui.btnToggleLabels.textContent = showRoadLabels ? 'Hide Road Labels' : 'Show Road Labels';
});

ui.btnPlaceMode.addEventListener('click', () => {
  placementMode.active = !placementMode.active;
  ui.btnPlaceMode.classList.toggle('active', placementMode.active);
  ui.btnPlaceMode.textContent = placementMode.active
    ? 'Click Road to Spawn: Active'
    : 'Click Road to Spawn: Off';
  ui.placeSeverityGroup.classList.toggle('hidden', !placementMode.active);
  canvas.classList.toggle('placement-active', placementMode.active);
  if (!placementMode.active) placementReticle.visible = false;
});

ui.sevButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    placementMode.severity = btn.dataset.sev || 'RANDOM';
    ui.sevButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    updateReticleAppearance();
  });
});

ui.btnClearCompare.addEventListener('click', () => {
  comparisonStats.fifo = { count: 0, totalTime: 0, criticalCount: 0, criticalTime: 0 };
  comparisonStats.smart = { count: 0, totalTime: 0, criticalCount: 0, criticalTime: 0 };
  responseHistory.length = 0;
  refreshComparisonUI();
  renderResultsCharts(getActiveHospitals());
});

// أحداث تطبيق عدد سيارات الإسعاف والمستشفيات وتصفير جدول مقارنة التوسع
ui.btnApplyAmbulances.addEventListener('click', () => {
  const val = parseInt(ui.inputAmbulanceCount.value, 10) || 4;
  const clamped = Math.max(1, Math.min(12, val));
  ui.inputAmbulanceCount.value = String(clamped);
  setAmbulanceCount(clamped);
});

ui.inputAmbulanceCount.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') ui.btnApplyAmbulances.click();
});

ui.btnApplyHospitals.addEventListener('click', () => {
  const hospVal = Math.max(1, Math.min(6, parseInt(ui.inputHospitalCount.value, 10) || 3));
  const bedsVal = Math.max(5, Math.min(25, parseInt(ui.inputHospitalBeds.value, 10) || 10));
  ui.inputHospitalCount.value = String(hospVal);
  ui.inputHospitalBeds.value = String(bedsVal);
  setHospitalConfig(hospVal, bedsVal);
});

ui.inputHospitalCount.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') ui.btnApplyHospitals.click();
});

ui.inputHospitalBeds.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') ui.btnApplyHospitals.click();
});

ui.openResultsLinks.forEach((btn) => {
  btn.addEventListener('click', () => {
    switchDashboardSection('results');
  });
});

ui.btnClearScaleCompare.addEventListener('click', () => {
  scaleComparisonStats.before = {
    responseCount: 0,
    responseTime: 0,
    missionCount: 0,
    missionTime: 0,
    configLabel: '4 Amb · 3 Hosp'
  };
  scaleComparisonStats.after = {
    responseCount: 0,
    responseTime: 0,
    missionCount: 0,
    missionTime: 0,
    configLabel: '>4 Amb / >3 Hosp'
  };
  refreshScaleComparisonUI();
});

// ============================================================================
// 12B. الدليل التفاعلي للعرض التقديمي (INTERACTIVE BILINGUAL PRESENTATION TOUR)
// ============================================================================

const TOUR_SLIDES = [
  {
    tabLabel: '1. Overview',
    section: 'command',
    titleEn: '1. Project Problem & Solution Overview',
    titleAr: '١. فكرة المشروع والمشكلة التي يحلها (NAJDA)',
    summaryEn:
      'NAJDA simulates 3D emergency ambulance dispatch along Greater Cairo’s Ring Road, replacing slow first-come queues with severity-aware smart routing.',
    summaryAr:
      'نظام NAJDA هو محاكاة ثلاثية الأبعاد لإدارة سيارات الإسعاف على الطريق الدائري بالقاهرة الكبرى، ويحل مشكلة تأخر الاستجابة للحالات الحرجة الناتج عن التوجيه التقليدي.',
    pointsEn: [
      'Inputs: Emergency classification (Critical / Urgent / Normal), injured count (1–100), injury type, and Ring Road location.',
      'Outputs: Real-time 3D routing, hospital bed tracking, response time analytics, and FIFO vs. Smart Priority comparison.',
      'Built strictly with HTML, CSS, Vanilla JavaScript, and Three.js.'
    ],
    pointsAr: [
      'المدخلات: تصنيف الحالة (حرج / عاجل / عادي)، عدد المصابين (1–100)، نوع الإصابة، وموقع الحادث على الدائري.',
      'المخرجات: توجيه حي على خريطة 3D، تحديث أسرة المستشفيات، حساب زمن الاستجابة، ومقارنة الأداء قبل وبعد التوجيه الذكي.',
      'مبني بالكامل باستخدام HTML و CSS و Vanilla JavaScript و Three.js.'
    ],
    actionDesc: 'Start the live simulation right now · تشغيل المحاكاة الحية الآن',
    actionBtn: 'Start Simulation · تشغيل المحاكاة',
    runAction: () => {
      if (!isRunning) ui.btnStart.click();
    }
  },
  {
    tabLabel: '2. Command Center',
    section: 'command',
    titleEn: '2. Command Center & Incident Composer',
    titleAr: '٢. مركز القيادة وإنشاء الحوادث متعددة المصابين',
    summaryEn:
      'The Command Center pairs topbar simulation controls and live KPI counters with an active fleet and incident queue monitor.',
    summaryAr:
      'تجمع شاشة مركز القيادة بين أزرار التحكم العلوية وشريط الإحصائيات اللحظية ولوحة متابعة سيارات الإسعاف والحوادث النشطة والمنتظرة.',
    pointsEn: [
      'Topbar Controls: Start, Pause, Reset, Simulation Speed (1x / 2x / 3x), and Dispatch Mode toggle.',
      'Generate Emergency: Opens a form to set injured patient count, injury type, classification, and interchange.',
      'Multi-Patient Dispatch: Assigns 1 ambulance per injured patient while remaining patients wait in the queue.'
    ],
    pointsAr: [
      'شريط التحكم العلوي: تشغيل، إيقاف مؤقت، إعادة ضبط، سرعات المحاكاة (1x / 2x / 3x)، والتبديل بين التوجيه الذكي و FIFO.',
      'زر Generate Emergency: يفتح نافذة لتحديد عدد المصابين ونوع الإصابة والتصنيف ومكان الحادث.',
      'تعدد المصابين: يتم توجيه سيارة إسعاف لكل مصاب مع وضع الباقي في طابور الانتظار.'
    ],
    actionDesc: 'Generate a sample multi-patient incident · توليد حادث متعدد المصابين للتجربة',
    actionBtn: 'Spawn 2-Patient Critical Incident · توليد حادث بمصابَين',
    runAction: () => {
      createEmergencyIncident({
        classification: 'CRITICAL',
        injuredCount: 2,
        injuryType: 'Multi-Vehicle Pileup'
      });
      if (!isRunning) ui.btnStart.click();
    }
  },
  {
    tabLabel: '3. 3D Ring Road',
    section: 'map',
    titleEn: '3. 3D Cairo Ring Road Map & Click-to-Spawn',
    titleAr: '٣. خريطة الطريق الدائري 3D والإضافة بالضغط المباشر',
    summaryEn:
      'Selecting 3D Ring Road Map expands the interactive Cairo geography with 12 Ring Road interchanges, the Nile, bridges, and live traffic.',
    summaryAr:
      'تغطي الخريطة 12 منطقة وتقاطعاً على الطريق الدائري بترتيبها الجغرافي الحقيقي (المنيب، المريوطية، الهرم، فيصل، صفط اللبن، شبرا، مسطرد، المرج، السلام، عدلي منصور، السويس، الأوتوستراد).',
    pointsEn: [
      'Elevated isometric camera supports mouse rotation, zoom, pan, and smooth Reset Camera.',
      'Click Road to Spawn: Set injured count, injury type, and severity, then click any road on the map (Ring Road or interior Cairo axes) to place an incident.',
      '3D markers display incident ID, classification color, injury type, and remaining injured count.'
    ],
    pointsAr: [
      'كاميرا علوية تدعم التدوير والتقريب والتحريك بالماوس مع زر إعادة الضبط.',
      'وضع Click Road to Spawn: يتيح إضافة حادث بالضغط مباشرة بالماوس على أي طريق بالخريطة (الدائري أو المحاور الداخلية) مع تحديد عدد المصابين.',
      'تظهر علامة ثلاثية الأبعاد فوق الحادث توضح التصنيف والعدد المتبقي للمصابين.'
    ],
    actionDesc: 'Activate click-to-spawn mode and jump to the map · تفعيل النقر على الطرق وعرض الخريطة',
    actionBtn: 'Enable Click-Road Mode & View Map · تفعيل الوضع وعرض الخريطة',
    runAction: () => {
      if (!placementMode.active) ui.btnPlaceMode.click();
      closeTourModal();
    }
  },
  {
    tabLabel: '4. Ambulances',
    section: 'ambulances',
    titleEn: '4. Configurable 3D Ambulance Fleet & Follow Camera',
    titleAr: '٤. أسطول سيارات الإسعاف القابل للزيادة وكاميرا التتبع',
    summaryEn:
      'Start with 4 ambulances or scale up to 12 via the fleet input. Every ambulance follows Ring Road lanes with a live floating label.',
    summaryAr:
      'يمكنك تعديل عدد سيارات الإسعاف من 1 إلى 12 سيارة عبر حقل الإدخال، وتسير كل سيارة على حارات الدائري وفوقها ملصق حي يتبعها.',
    pointsEn: [
      'Fleet Size Input (1–12): Increase ambulances at any time and watch waiting incidents dispatch immediately.',
      'Floating Labels: Show AMBULANCE 01–12 and live status (CRITICAL Red, URGENT Orange, NORMAL Green, AVAILABLE Gray).',
      'Follow Camera: Click any ambulance in 3D or press Follow on its card to track it dynamically.'
    ],
    pointsAr: [
      'حقل عدد سيارات الإسعاف (1–12): زوّد الأسطول في أي وقت لتقليل زمن الانتظار والاستجابة.',
      'ملصق حي فوق كل سيارة يوضح رقمها وحالتها (حرج أحمر، عاجل برتقالي، عادي أخضر، متاح رمادي).',
      'كاميرا التتبع: اضغط Follow بجانب أي سيارة أو اضغط على السيارة بالخريطة لتتبعها لحظياً.'
    ],
    actionDesc: 'Track AMBULANCE 01 in 3D · تتبع سيارة الإسعاف الأولى بالخريطة',
    actionBtn: 'Follow AMBULANCE 01 & Close · تتبع سيارة 01',
    runAction: () => {
      startFollowingAmbulance('AMB-01');
      closeTourModal();
    }
  },
  {
    tabLabel: '5. Hospitals',
    section: 'hospitals',
    titleEn: '5. Configurable Greater Cairo Hospitals & Bed Capacity',
    titleAr: '٥. مستشفيات القاهرة الكبرى والتحكم في عددها والأسرة',
    summaryEn:
      'Scale from 3 baseline Cairo hospitals up to 6 connected centers and customize bed capacity per hospital.',
    summaryAr:
      'يمكنك زيادة عدد المستشفيات من 3 حتى 6 مستشفيات متصلة بمحاور الدائري، مع ضبط عدد الأسرة في كل مستشفى.',
    pointsEn: [
      'Hospitals Input (1–6) & Beds Input (5–25): Dynamically opens extra Cairo hospital hubs in 3D.',
      'Smart Hospital Selection: Balances road travel distance and available bed capacity.',
      'Per-Patient Bed Deduction: Deducts 1 bed per delivered patient and recovers beds over time.'
    ],
    pointsAr: [
      'حقول عدد المستشفيات (1–6) والأسرة: تظهر المستشفيات الإضافية فوراً على الخريطة ثلاثية الأبعاد.',
      'يختار النظام المستشفى الأنسب بناءً على أقصر مسافة على الطريق وتوفر الأسرة.',
      'يتم خصم سرير واحد عن كل مصاب يصل للمستشفى مع تعافٍ تدريجي للأسرة.'
    ]
  },
  {
    tabLabel: '6. Smart vs FIFO',
    section: 'command',
    titleEn: '6. Smart Priority vs. Standard FIFO Dispatch',
    titleAr: '٦. الفرق بين التوجيه الذكي (Smart) والتقليدي (FIFO)',
    summaryEn:
      'Compare traditional First-In First-Out queuing against Smart Priority preemption during heavy incident waves.',
    summaryAr:
      'يوضح النظام الفرق بين الطابور التقليدي (FIFO) الذي يخدم البلاغات حسب وقت وصولها، والتوجيه الذكي الذي يعطي الأولوية لخطورة الحالة.',
    pointsEn: [
      'Standard FIFO: Dispatches strictly in arrival order—Critical cases wait behind earlier Normal cases.',
      'Smart Priority: Sorts the waiting queue (Critical > Urgent > Normal) and preempts en-route Normal dispatches when a Critical emergency occurs.',
      'Busy Wave (6): Spawns 6 mixed incidents at once to demonstrate queue sorting and preemption live.'
    ],
    pointsAr: [
      'التوجيه التقليدي (FIFO): يعالج البلاغات بالترتيب الزمني فقط، مما يؤخر الحالات الحرجة وقت الزحام.',
      'التوجيه الذكي (Smart Priority): يرتّب الطابور حسب الخطورة، ويحوّل سيارة متجهة لحالة عادية لإنقاذ حالة حرجة فوراً.',
      'زر Busy Wave (6): يولّد 6 بلاغات متزامنة لاختبار الطابور والأولوية.'
    ],
    actionDesc: 'Trigger 6 mixed incidents in Smart Priority mode · تشغيل موجة ازدحام بالوضع الذكي',
    actionBtn: 'Trigger Busy Wave (6) · تشغيل موجة الازدحام',
    runAction: () => {
      dispatchMode = 'smart';
      ui.strategyButtons.forEach((b) => b.classList.toggle('active', b.dataset.mode === 'smart'));
      ui.btnBusyWave.click();
    }
  },
  {
    tabLabel: '7. Live Results',
    section: 'results',
    titleEn: '7. Live Results & Before/After Scaling Comparison',
    titleAr: '٧. نتائج المحاكاة ومقارنة الوقت قبل وبعد زيادة الموارد',
    summaryEn:
      'All statistics calculate live from simulation events, including Before vs. After comparisons for both Dispatch Mode and Fleet/Hospital scaling.',
    summaryAr:
      'تُحسب جميع الإحصائيات لحظياً من الأحداث الفعلية، وتشمل مقارنة الوقت قبل وبعد التوجيه الذكي وكذلك قبل وبعد زيادة سيارات الإسعاف والمستشفيات.',
    pointsEn: [
      'Tracks Total Incidents, Injured, Completed Missions, Average Response Time, and Fleet Utilization.',
      'Before vs. After Fleet & Hospital Scaling: Compares Response Time and Total Hospital Mission Time between Baseline (4 Amb, 3 Hosp) and Scaled setups.',
      'Also compares Standard FIFO vs. Smart Priority Critical response speed and logs every dispatch.'
    ],
    pointsAr: [
      'حساب إجمالي الحوادث والمصابين، المهام المكتملة، متوسط زمن الاستجابة، ونسبة استغلال السيارات.',
      'مقارنة قبل وبعد زيادة الموارد: تقيس فرق زمن الاستجابة والزمن الكلي للوصول للمستشفى بين الأساس (4 سيارات و3 مستشفيات) وبعد الزيادة.',
      'عرض توزيع الحالات وحصيلة كل مستشفى وسجل التحويلات الفورية.'
    ],
    actionDesc: 'Inspect the live Results panel · عرض لوحة النتائج الحية الآن',
    actionBtn: 'Close & View Results · إغلاق وعرض النتائج',
    runAction: () => {
      closeTourModal();
    }
  }
];

let tourCurrentStep = 0;
let tourLangMode = 'both';

function renderTourModal() {
  const slide = TOUR_SLIDES[tourCurrentStep];
  if (!slide) return;

  // مزامنة القسم النشط في اللوحة الخلفية ليرى الحضور الصفحة المشروحة مباشرة
  switchDashboardSection(slide.section);

  ui.tourCounter.textContent = `${tourCurrentStep + 1} / ${TOUR_SLIDES.length}`;
  ui.tourTitleEn.textContent = slide.titleEn;
  ui.tourTitleAr.textContent = slide.titleAr;
  ui.tourSummaryEn.textContent = slide.summaryEn;
  ui.tourSummaryAr.textContent = slide.summaryAr;

  ui.tourPointsEn.innerHTML = slide.pointsEn.map((pt) => `<li>${escapeHtml(pt)}</li>`).join('');
  ui.tourPointsAr.innerHTML = slide.pointsAr.map((pt) => `<li>${escapeHtml(pt)}</li>`).join('');

  ui.tourCardEn.classList.toggle('hidden', tourLangMode === 'ar');
  ui.tourCardAr.classList.toggle('hidden', tourLangMode === 'en');
  ui.tourColumns.classList.toggle('single-col', tourLangMode !== 'both');

  ui.tourStepsBar.innerHTML = TOUR_SLIDES.map(
    (s, idx) =>
      `<button type="button" class="tour-step-tab ${idx === tourCurrentStep ? 'active' : ''}" data-step="${idx}">${escapeHtml(s.tabLabel)}</button>`
  ).join('');

  ui.tourStepsBar.querySelectorAll('.tour-step-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      tourCurrentStep = Number(tab.dataset.step) || 0;
      renderTourModal();
    });
  });

  if (slide.runAction && slide.actionBtn) {
    ui.tourActionBar.classList.remove('hidden');
    ui.tourActionDesc.textContent = slide.actionDesc || '';
    ui.btnTourAction.textContent = slide.actionBtn;
  } else {
    ui.tourActionBar.classList.add('hidden');
  }

  ui.btnTourPrev.disabled = tourCurrentStep === 0;
  ui.btnTourNext.textContent =
    tourCurrentStep === TOUR_SLIDES.length - 1 ? 'Finish · إنهاء' : 'Next · التالي';
}

function openTourModal(stepIndex = 0) {
  tourCurrentStep = Math.max(0, Math.min(TOUR_SLIDES.length - 1, stepIndex));
  ui.tourModal.classList.remove('hidden');
  renderTourModal();
}

function closeTourModal() {
  ui.tourModal.classList.add('hidden');
}

ui.btnOpenTour.addEventListener('click', () => openTourModal(0));
ui.btnCloseTour.addEventListener('click', closeTourModal);

ui.tourModal.addEventListener('click', (e) => {
  if (e.target === ui.tourModal) closeTourModal();
});

ui.tourLangButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    tourLangMode = btn.dataset.lang || 'both';
    ui.tourLangButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    renderTourModal();
  });
});

ui.btnTourPrev.addEventListener('click', () => {
  if (tourCurrentStep > 0) {
    tourCurrentStep -= 1;
    renderTourModal();
  }
});

ui.btnTourNext.addEventListener('click', () => {
  if (tourCurrentStep < TOUR_SLIDES.length - 1) {
    tourCurrentStep += 1;
    renderTourModal();
  } else {
    closeTourModal();
  }
});

ui.btnTourAction.addEventListener('click', () => {
  const slide = TOUR_SLIDES[tourCurrentStep];
  if (slide && typeof slide.runAction === 'function') {
    slide.runAction();
  }
});

document.addEventListener('keydown', (e) => {
  if (ui.tourModal.classList.contains('hidden')) return;
  if (e.key === 'Escape') {
    closeTourModal();
  } else if (e.key === 'ArrowRight') {
    if (tourCurrentStep < TOUR_SLIDES.length - 1) {
      tourCurrentStep += 1;
      renderTourModal();
    }
  } else if (e.key === 'ArrowLeft') {
    if (tourCurrentStep > 0) {
      tourCurrentStep -= 1;
      renderTourModal();
    }
  }
});

// ============================================================================
// 13. ضبط أبعاد الشاشة وحلقة الرسوميات الرئيسية (Animation Loop)
// ============================================================================

function handleResize() {
  const w = viewportEl.clientWidth;
  const h = viewportEl.clientHeight;
  if (w === 0 || h === 0) return;

  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}

if (ui.btnThemeToggle) {
  ui.btnThemeToggle.addEventListener('click', () => {
    applyTheme(isDarkTheme() ? 'light' : 'dark');
  });
}

let initialTheme = 'dark';
try {
  const saved = localStorage.getItem('najda_theme');
  if (saved === 'light' || saved === 'dark') initialTheme = saved;
} catch {
  // Default to dark
}
applyTheme(initialTheme);

window.addEventListener('resize', handleResize);
handleResize();
refreshDashboardUI();
updateSimControlButtons();

if (!isSoftwareGl) {
  renderer.compile(scene, camera);
}

let frameId = 0;
let lastFrameTime = performance.now();
let uiSyncTimer = 0;

// دالة مزامنة في حالة المعالجة البرمجية (Software WebGL) لتفادي تجميد المتصفح
function afterDraw(cb) {
  const gl = renderer.getContext();
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const poll = () => {
    const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
    if (state === gl.UNSIGNALED) {
      frameId = window.setTimeout(poll, 5);
    } else {
      if (sync) gl.deleteSync(sync);
      frameId = window.setTimeout(cb, 80);
    }
  };
  frameId = window.setTimeout(poll, 5);
}

// حلقة المحاكاة الرئيسية: تحسب الفارق الزمني، تحرك السيارات والمرور، وتُحدث المشهد 3D والملصقات
function tick(now = performance.now()) {
  const realDt = Math.min((now - lastFrameTime) / 1000, 0.1);
  lastFrameTime = now;

  if (isRunning) {
    const simDt = realDt * simSpeed;
    simTime += simDt;
    simStats.totalFleetTime += ambulances.length * simDt;

    autoIncidentCooldown -= simDt;
    if (autoIncidentCooldown <= 0) {
      if (incidents.length < 8) {
        createEmergencyIncident();
      }
      autoIncidentCooldown = 6.5 + Math.random() * 3.5;
    }

    advanceAmbulances(simDt);
    updateTraffic(simDt);
    updateHospitalDischarges(simDt);

    uiSyncTimer += realDt;
    if (uiSyncTimer >= 0.2) {
      uiSyncTimer = 0;
      refreshDashboardUI();
    }
  } else if (simTime === 0) {
    // تحريك حركة المرور بهدوء على الخريطة قبل بدء المحاكاة (وتتوقف عند الضغط على Pause)
    updateTraffic(realDt * 0.65);
  }

  updateCameraTracking(realDt);
  controls.update();

  animateIncidentMarkers(now * 0.001);
  renderer.render(scene, camera);
  updateProjectedLabels();

  if (isSoftwareGl) {
    afterDraw(() => tick(performance.now()));
  } else {
    frameId = requestAnimationFrame(tick);
  }
}

tick();
