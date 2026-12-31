document.addEventListener('DOMContentLoaded', () => {
    // --- DOM ELEMENT REFERENCES ---
    const $ = (id) => document.getElementById(id);
    const loginPage = $('loginPage');
    const dashboardPage = $('dashboardPage');
    const loginForm = $('loginForm');
    const loginBtn = $('loginBtn');
    const loginError = $('loginError');
    const pageTitleEl = document.querySelector('.page-title');
    const statEls = {
        activeTourists: $('activeTourists'),
        totalTourists: $('totalTourists'),
        emergencyAlerts: $('emergencyAlerts'),
        highRiskAreas: $('highRiskAreas'),
    };
    const pages = {
        dashboard: $('dashboardHome'),
        emergency: $('emergencyPage'),
        messages: $('messagesPage'),
        tourists: $('touristsPage'),
        geofence: $('geofencePage'),
        analytics: $('analyticsPage'),
        settings: $('settingsPage'),
        profile: $('touristProfilePage'),
    };
    // Titles for pages that have no sidebar entry
    const PAGE_TITLES = { profile: 'Tourist Profile' };
    const sidebar = $('sidebar');
    const sidebarToggle = $('sidebarToggle');
    const sidebarBackdrop = $('sidebarBackdrop');
    const sidebarMenuItems = document.querySelectorAll('.sidebar-menu .menu-item');
    const connectionEl = $('connectionStatus');
    const lastUpdatedEl = $('lastUpdated');
    const incidentsBadge = $('incidentsBadge');
    const messagesBadge = $('messagesBadge');
    const unreadStat = $('unreadStat');
    const activityList = $('activityList');
    const emergencyList = $('emergencyList');
    const incidentFilter = $('incidentFilter');
    const incidentSummary = $('incidentSummary');
    const conversationList = $('conversationList');
    const touristsTableBody = $('touristsTableBody');
    const touristSearch = $('touristSearch');
    const touristFilterButtons = document.querySelectorAll('#touristFilters .chip-filter');
    const sortButtons = document.querySelectorAll('#touristsPage .sort-btn');
    const geofenceForm = $('geofenceForm');
    const geofenceEls = {
        id: $('geofenceId'),
        name: $('geofenceName'),
        latitude: $('latitude'),
        longitude: $('longitude'),
        radius: $('radius'),
        radiusRange: $('radiusRange'),
        levelButtons: document.querySelectorAll('#dangerLevelPicker [data-level]'),
        title: $('geofenceFormTitle'),
        hint: $('geofenceFormHint'),
        submit: $('geofenceSubmitBtn'),
        cancel: $('geofenceCancelBtn'),
        error: $('geofenceError'),
        table: $('geofenceTableBody'),
        count: $('zoneCount'),
    };
    const toastContainer = $('toastContainer');
    const profileEls = {
        header: $('profileHeader'),
        details: $('profileDetails'),
        locationInfo: $('profileLocationInfo'),
        incidents: $('profileIncidents'),
        incidentCount: $('profileIncidentCount'),
    };
    const chatEls = {
        messages: $('chatMessages'),
        form: $('chatForm'),
        input: $('chatInput'),
        sendBtn: $('chatSendBtn'),
        subtitle: $('chatSubtitle'),
        quickReplies: $('chatQuickReplies'),
    };
    const settingsEls = {
        themeButtons: document.querySelectorAll('#themePicker [data-theme]'),
        soundIncidents: $('soundIncidents'),
        soundMessages: $('soundMessages'),
        notifyBtn: $('notifyBtn'),
        notifyStatus: $('notifyStatus'),
        refreshInterval: $('refreshInterval'),
    };

    // --- STATE & CONFIG ---
    // Relative URL: works on localhost, LAN IPs and ngrok without changes
    const API_URL = '/api';
    const BASE_TITLE = document.title;
    const INDIA_CENTER = [22.5, 79];
    const DAY_MS = 24 * 60 * 60 * 1000;
    const OPEN_STATUSES = ['New', 'Acknowledged', 'In Progress'];
    const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const TILE_OPTIONS = { attribution: '&copy; OpenStreetMap', maxZoom: 19 };
    const SETTINGS_KEY = 'stsAdminSettings'; // also read by js/theme.js
    const DEFAULT_SETTINGS = { theme: 'system', soundIncidents: true, soundMessages: true, desktopNotify: false, refreshSeconds: 30 };

    let token = null;
    let map;
    let touristLayer;
    let socket = null;
    let refreshTimer = null;
    let sessionTimer = null;
    let currentPage = 'dashboard';
    let mapFitted = false;
    const touristMarkers = new Map(); // tourist id -> Leaflet marker (updated in place, not recreated)
    let geofenceLayers = [];
    let allGeofences = [];
    let allTourists = [];
    let touristsFetchedAt = 0;
    let touristsRequest = null;
    let touristFilter = 'all';
    let touristSort = { key: 'lastActive', dir: 'desc' };
    let incidentFilterValue = 'open';
    let conversations = [];
    let conversationsRequest = null;
    const charts = {};
    // Geofence editor
    let geofenceMap = null;
    let zoneLayer = null;
    let draftCircle = null;
    let draftMarker = null;
    let draftLevel = 'safe';
    // Tourist profile page and its chat panel
    let profileMap = null;
    let profileMarker = null;
    let sharedLocationMarker = null;
    const profile = { id: null, returnPage: 'tourists', centered: false };
    const chat = { touristId: null, messages: [], hasMore: false, loadingOlder: false };

    const loadSettings = () => {
        try {
            return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
        } catch {
            return { ...DEFAULT_SETTINGS };
        }
    };
    const settings = loadSettings();
    const saveSettings = () => localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));

    // --- HELPERS ---
    // Escape anything user-supplied before putting it into innerHTML (names, descriptions...)
    const escapeHtml = (value) =>
        String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const cssToken = (value, fallback = '') => (String(value ?? fallback).toLowerCase().replace(/[^a-z0-9_-]/g, '') || fallback);

    const formatDate = (value) => (value ? new Date(value).toLocaleString() : 'N/A');

    const formatDay = (value) =>
        value ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'N/A';

    const formatClock = (value) => new Date(value).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

    const timeAgo = (value) => {
        if (!value) return 'never';
        const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000);
        if (seconds < 45) return 'just now';
        const minutes = Math.round(seconds / 60);
        if (minutes < 60) return `${minutes} min ago`;
        const hours = Math.round(minutes / 60);
        if (hours < 24) return `${hours} h ago`;
        const days = Math.round(hours / 24);
        return days < 30 ? `${days} d ago` : formatDay(value);
    };

    const dayLabel = (value) => {
        const date = new Date(value);
        const today = new Date();
        const yesterday = new Date(today.getTime() - DAY_MS);
        if (date.toDateString() === today.toDateString()) return 'Today';
        if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
        return formatDay(value);
    };

    const ageFrom = (dateOfBirth) => {
        if (!dateOfBirth) return null;
        const dob = new Date(dateOfBirth);
        const now = new Date();
        let age = now.getFullYear() - dob.getFullYear();
        const monthDiff = now.getMonth() - dob.getMonth();
        if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < dob.getDate())) age -= 1;
        return age;
    };

    const formatDistance = (metres) =>
        metres >= 1000 ? `${(metres / 1000).toFixed(metres % 1000 === 0 ? 0 : 1)} km` : `${Math.round(metres)} m`;

    const touristName = (t) => (t?.personalInfo ? `${t.personalInfo.firstName} ${t.personalInfo.lastName}` : 'Unknown');

    const initials = (name) =>
        String(name || '').split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('') || '?';

    const telHref = (phone) => `tel:${String(phone || '').replace(/[^\d+]/g, '')}`;

    const debounce = (fn, ms) => {
        let timer;
        return (...args) => {
            clearTimeout(timer);
            timer = setTimeout(() => fn(...args), ms);
        };
    };

    // Reads the (unverified) JWT payload for display: who is logged in and when the session ends
    const tokenPayload = (jwt) => {
        try {
            return JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        } catch {
            return {};
        }
    };

    const setBadge = (el, count) => {
        const n = Number(count) || 0;
        el.textContent = n > 99 ? '99+' : String(n);
        el.classList.toggle('hidden', n === 0);
    };

    const showToast = (message, type = 'info', timeout = 5000, onClick = null) => {
        const el = document.createElement('div');
        el.className = `toast ${cssToken(type, 'info')}`;
        el.textContent = message;
        if (onClick) {
            el.classList.add('clickable');
            el.title = 'Click to open';
            el.addEventListener('click', () => {
                el.remove();
                onClick();
            });
        }
        toastContainer.appendChild(el);
        // Keep at most 4 toasts on screen during a burst of events
        while (toastContainer.children.length > 4) toastContainer.firstElementChild.remove();
        setTimeout(() => el.remove(), timeout);
    };

    class AuthError extends Error {}
    class NetworkError extends Error {}

    // fetch wrapper: adds the token, parses JSON, and only logs out on a real 401
    const api = async (path, options = {}) => {
        const headers = { ...options.headers, Authorization: `Bearer ${token}` };
        if (options.body && !(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';

        let res;
        try {
            res = await fetch(`${API_URL}${path}`, { ...options, headers });
        } catch {
            throw new NetworkError('Cannot reach the server. Retrying automatically…');
        }
        if (res.status === 401) {
            handleLogout();
            throw new AuthError('Session expired, please log in again');
        }
        const body = await res.json().catch(() => ({}));
        if (!res.ok || body.success === false) {
            throw new Error(body.error || `Request failed (${res.status})`);
        }
        return body;
    };

    let lastNetworkToast = 0;
    const reportError = (error) => {
        if (error instanceof AuthError) return; // already handled by logout
        if (error instanceof NetworkError) {
            // One message per minute instead of one per failed request
            setConnection('offline');
            if (Date.now() - lastNetworkToast > 60000) {
                lastNetworkToast = Date.now();
                showToast(error.message, 'error');
            }
            return;
        }
        console.error(error);
        showToast(error.message, 'error');
    };

    // --- THEME ---
    const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

    const updateChartTheme = () => {
        if (!window.Chart) return;
        window.Chart.defaults.color = cssVar('--color-text-secondary') || '#666';
        window.Chart.defaults.borderColor = cssVar('--color-card-border-inner') || 'rgba(0, 0, 0, 0.1)';
        Object.values(charts).forEach((c) => c.update());
    };

    const applyTheme = (theme) => {
        if (theme === 'light' || theme === 'dark') document.documentElement.setAttribute('data-color-scheme', theme);
        else document.documentElement.removeAttribute('data-color-scheme');
        updateChartTheme();
    };
    window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', updateChartTheme);

    // --- SOUND & DESKTOP NOTIFICATIONS ---
    // Browsers only allow sound after the user has clicked or typed on the page
    let audioCtx = null;
    const unlockAudio = () => {
        try {
            audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
            if (audioCtx.state === 'suspended') audioCtx.resume();
        } catch {
            audioCtx = null;
        }
    };
    document.addEventListener('pointerdown', unlockAudio, { once: true });
    document.addEventListener('keydown', unlockAudio, { once: true });

    const SOUND_PATTERNS = {
        incident: [[880, 0.16], [660, 0.16], [880, 0.16], [660, 0.24]],
        message: [[660, 0.1], [990, 0.14]],
    };
    const playSound = (kind) => {
        if (!audioCtx) return;
        try {
            let t = audioCtx.currentTime + 0.02;
            SOUND_PATTERNS[kind].forEach(([freq, duration]) => {
                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, t);
                gain.gain.setValueAtTime(0.0001, t);
                gain.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
                osc.connect(gain);
                gain.connect(audioCtx.destination);
                osc.start(t);
                osc.stop(t + duration + 0.05);
                t += duration + 0.07;
            });
        } catch {
            /* audio not available */
        }
    };

    const notificationsSupported = () => 'Notification' in window;

    const notifyDesktop = (title, body, onClick, { force = false } = {}) => {
        if (!settings.desktopNotify || !notificationsSupported() || Notification.permission !== 'granted') return;
        // If the admin is looking at the page, the toast is enough
        if (!force && document.visibilityState === 'visible' && document.hasFocus()) return;
        try {
            const n = new Notification(title, { body });
            n.onclick = () => {
                window.focus();
                n.close();
                onClick?.();
            };
        } catch {
            /* some browsers only allow notifications from a service worker */
        }
    };

    const alertNewIncident = (incident, tourist) => {
        const who = tourist?.name || 'Unknown tourist';
        const open = tourist?.id ? () => openTouristProfile(tourist.id) : () => showPage('emergency');
        showToast(`🚨 ${incident.type}: ${who}`, 'emergency', 10000, open);
        if (settings.soundIncidents) playSound('incident');
        notifyDesktop(`🚨 ${incident.type}`, `${who}${incident.severity ? ` · ${incident.severity}` : ''}`, open);
    };

    // --- CONNECTION STATUS ---
    const CONNECTION_LABELS = { live: 'Live', connecting: 'Connecting…', offline: 'Offline – retrying' };
    const setConnection = (state) => {
        connectionEl.className = `connection-pill ${state}`;
        connectionEl.querySelector('.label').textContent = CONNECTION_LABELS[state];
    };

    // --- AUTH / NAVIGATION ---
    const handleLogout = () => {
        token = null;
        localStorage.removeItem('adminToken');
        clearInterval(refreshTimer);
        refreshTimer = null;
        clearTimeout(sessionTimer);
        socket?.disconnect();
        socket = null;
        leaveProfile();
        allTourists = [];
        touristsFetchedAt = 0;
        conversations = [];
        updateMessagesBadge(0);
        setBadge(incidentsBadge, 0);
        setSidebarOpen(false);
        showLogin();
    };

    const setSidebarOpen = (open) => {
        sidebar.classList.toggle('open', open);
        sidebarBackdrop.classList.toggle('hidden', !open);
        sidebarToggle.setAttribute('aria-expanded', String(open));
    };

    const showPage = (pageKey) => {
        if (!pages[pageKey]) return;
        if (currentPage === 'profile' && pageKey !== 'profile') leaveProfile();
        if (currentPage === 'geofence' && pageKey !== 'geofence') resetGeofenceForm();
        currentPage = pageKey;
        Object.values(pages).forEach((page) => page.classList.add('hidden'));
        pages[pageKey].classList.remove('hidden');
        window.scrollTo(0, 0);

        // The profile page has no menu entry: keep the page it was opened from highlighted
        const activeMenuItem = document.querySelector(`.menu-item[data-page="${pageKey}"]`);
        if (activeMenuItem) {
            sidebarMenuItems.forEach((item) => {
                item.classList.toggle('active', item === activeMenuItem);
                if (item === activeMenuItem) item.setAttribute('aria-current', 'page');
                else item.removeAttribute('aria-current');
            });
        }
        pageTitleEl.textContent = PAGE_TITLES[pageKey] || activeMenuItem?.querySelector('span')?.textContent || 'Dashboard';

        switch (pageKey) {
            case 'dashboard':
                setTimeout(() => map?.invalidateSize(), 0); // map was hidden
                fetchTouristsIfStale();
                break;
            case 'tourists':
                renderTouristsTable();
                fetchTouristsIfStale();
                break;
            case 'emergency':
                fetchEmergencyAlerts();
                break;
            case 'messages':
                renderConversations();
                fetchConversations();
                break;
            case 'geofence':
                initGeofenceMap();
                setTimeout(() => geofenceMap.invalidateSize(), 0);
                renderZonesOnEditorMap();
                fetchGeofences();
                break;
            case 'analytics':
                loadAnalytics();
                break;
            case 'settings':
                syncSettingsUi();
                break;
            case 'profile':
                if (profileMap) setTimeout(() => profileMap.invalidateSize(), 0);
                break;
            default:
                break;
        }
    };

    const scheduleRefresh = () => {
        clearInterval(refreshTimer);
        refreshTimer = settings.refreshSeconds > 0
            // Skipped while the tab is hidden; we catch up as soon as it is visible again
            ? setInterval(() => { if (!document.hidden) refreshAll(); }, settings.refreshSeconds * 1000)
            : null;
    };

    const showDashboard = () => {
        const payload = tokenPayload(token);
        const adminName = payload.id || 'admin';
        $('adminName').textContent = adminName;
        $('settingsAdminName').textContent = adminName;
        $('sessionInfo').textContent = payload.exp
            ? `Your session ends at ${formatClock(payload.exp * 1000)} on ${formatDay(payload.exp * 1000)}.`
            : '';
        clearTimeout(sessionTimer);
        if (payload.exp) {
            sessionTimer = setTimeout(() => {
                handleLogout();
                showToast('Your session has ended. Please log in again.', 'info', 8000);
            }, payload.exp * 1000 - Date.now());
        }

        loginPage.classList.add('hidden');
        dashboardPage.classList.remove('hidden');
        initMap();
        showPage('dashboard');
        connectSocket();
        fetchGeofences();
        refreshAll();
        scheduleRefresh();
    };

    const showLogin = () => {
        loginPage.classList.remove('hidden');
        dashboardPage.classList.add('hidden');
        setTimeout(() => $('username').focus(), 0);
    };

    // --- MAP ---
    const newTileLayer = () => L.tileLayer(TILE_URL, TILE_OPTIONS);

    const initMap = () => {
        if (map) return;
        // Canvas rendering keeps the map fast with hundreds of tourist markers
        map = L.map('map', { preferCanvas: true }).setView([28.6139, 77.209], 5);
        newTileLayer().addTo(map);
        touristLayer = L.layerGroup().addTo(map);

        // "View profile" buttons inside marker popups
        map.getContainer().addEventListener('click', (e) => {
            const btn = e.target.closest('.popup-profile-btn');
            if (btn) openTouristProfile(btn.dataset.touristId, 'dashboard');
        });
    };

    const MARKER_STYLES = {
        sos: { radius: 9, color: '#991b1b', fillColor: '#ef4444' },
        risk: { radius: 7, color: '#92400e', fillColor: '#f59e0b' },
        ok: { radius: 6, color: '#115e59', fillColor: '#14b8a6' },
    };
    const markerKind = (t) => (t.status === 'emergency' ? 'sos' : t.riskLevel === 'high' ? 'risk' : 'ok');

    const markerPopup = (t) => `
        <div class="map-popup">
            <strong>${escapeHtml(touristName(t))}</strong>
            <div>${escapeHtml(t.status)} · ${escapeHtml(t.riskLevel || 'n/a')} risk</div>
            <div class="map-popup-muted">Seen ${escapeHtml(timeAgo(t.currentLocation?.timestamp || t.lastActiveAt))}</div>
            <button type="button" class="btn btn--sm btn--primary popup-profile-btn" data-tourist-id="${escapeHtml(t._id)}">View profile</button>
        </div>`;

    // Moves/restyles existing markers instead of removing and re-adding all of them on every refresh
    const updateTouristMarkers = (tourists) => {
        if (!map) return;
        const seen = new Set();
        tourists.forEach((t) => {
            const { latitude, longitude } = t.currentLocation?.coordinates || {};
            if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
            const id = String(t._id);
            seen.add(id);
            const kind = markerKind(t);
            const style = { ...MARKER_STYLES[kind], weight: 2, fillOpacity: 0.9 };
            let marker = touristMarkers.get(id);
            if (!marker) {
                marker = L.circleMarker([latitude, longitude], style).bindPopup(markerPopup(t)).addTo(touristLayer);
                touristMarkers.set(id, marker);
            } else {
                marker.setLatLng([latitude, longitude]);
                marker.setStyle(style);
                marker.setRadius(style.radius);
                marker.setPopupContent(markerPopup(t));
            }
            if (kind === 'sos') marker.bringToFront();
        });
        for (const [id, marker] of touristMarkers) {
            if (!seen.has(id)) {
                touristLayer.removeLayer(marker);
                touristMarkers.delete(id);
            }
        }
        if (!mapFitted && touristMarkers.size) {
            mapFitted = true;
            fitMapToTourists();
        }
    };

    const fitMapToTourists = () => {
        const points = [...touristMarkers.values()].map((m) => m.getLatLng());
        if (points.length) map.fitBounds(L.latLngBounds(points).pad(0.15), { maxZoom: 13 });
    };

    // --- DATA LOADING ---
    // Only fetches what the current page shows; geofences come via the socket instead of polling
    const refreshAll = () => {
        if (!token) return;
        fetchDashboardData();
        fetchConversationsSoon();
        if (currentPage === 'dashboard' || currentPage === 'tourists') fetchTourists();
        if (currentPage === 'emergency') fetchEmergencyAlerts();
        if (currentPage === 'profile') loadProfile();
        if (currentPage === 'analytics') loadAnalytics();
    };
    // Several socket events can arrive at once: refresh once
    const refreshSoon = debounce(refreshAll, 400);

    const fetchDashboardData = async () => {
        try {
            const { data } = await api('/admin/dashboard/stats');
            Object.entries(statEls).forEach(([key, el]) => { el.textContent = data[key] ?? 0; });
            setBadge(incidentsBadge, data.emergencyAlerts);
            updateActivityList(data.recentAlerts);
            lastUpdatedEl.textContent = `Updated ${new Date().toLocaleTimeString()}`;
            if (socket?.connected) setConnection('live');
        } catch (error) { reportError(error); }
    };

    const activityIcon = (status) => {
        if (OPEN_STATUSES.includes(status)) return ['emergency', 'fa-triangle-exclamation'];
        if (status === 'False Alarm') return ['muted', 'fa-ban'];
        return ['resolved', 'fa-circle-check'];
    };

    const updateActivityList = (alerts) => {
        if (!alerts?.length) {
            activityList.innerHTML = '<div class="empty-state"><i class="fas fa-circle-check"></i> No incidents in the last 24 hours.</div>';
            return;
        }
        activityList.innerHTML = alerts.map((alert) => {
            const touristId = alert.touristId?._id;
            const [cls, icon] = activityIcon(alert.status);
            const link = touristId ? `data-tourist-id="${escapeHtml(touristId)}" role="button" tabindex="0" title="Open profile"` : '';
            return `
            <div class="activity-item ${touristId ? 'clickable' : ''}" ${link}>
                <div class="activity-icon ${cls}"><i class="fas ${icon}"></i></div>
                <div class="activity-content">
                    <p><strong>${escapeHtml(alert.type)}</strong> &middot; ${escapeHtml(alert.status)}</p>
                    <p>${escapeHtml(touristName(alert.touristId))}</p>
                    <span class="activity-time" title="${escapeHtml(formatDate(alert.createdAt))}">${escapeHtml(timeAgo(alert.createdAt))}</span>
                </div>
            </div>`;
        }).join('');
    };

    // --- EMERGENCY ALERTS ---
    const INCIDENT_ACTIONS = [
        { status: 'Acknowledged', label: 'Acknowledge', cls: 'btn--secondary', from: ['New'] },
        { status: 'In Progress', label: 'In Progress', cls: 'btn--secondary', from: ['New', 'Acknowledged'] },
        { status: 'Resolved', label: 'Resolve', cls: 'btn--primary', from: ['New', 'Acknowledged', 'In Progress'] },
        { status: 'False Alarm', label: 'False Alarm', cls: 'btn--outline', from: ['New', 'Acknowledged', 'In Progress'] },
    ];

    const renderIncidentSummary = (incidents) => {
        if (incidentFilterValue !== 'open') {
            incidentSummary.innerHTML = `<span class="summary-pill">${incidents.length} incident${incidents.length === 1 ? '' : 's'}</span>`;
            return;
        }
        const count = (key, value) => incidents.filter((i) => i[key] === value).length;
        incidentSummary.innerHTML = [
            ['Critical', count('severity', 'Critical'), 'critical'],
            ['New', count('status', 'New'), 'new'],
            ['Acknowledged', count('status', 'Acknowledged'), ''],
            ['In progress', count('status', 'In Progress'), ''],
        ]
            .filter(([, n]) => n > 0)
            .map(([label, n, cls]) => `<span class="summary-pill ${cls}">${n} ${escapeHtml(label)}</span>`)
            .join('');
    };

    const renderIncidentCard = (incident) => {
        const severity = cssToken(incident.severity, 'medium');
        const [lng, lat] = incident.location?.coordinates || [];
        const hasLocation = Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
        const touristId = incident.touristId?._id;
        const actions = INCIDENT_ACTIONS.filter((a) => a.from.includes(incident.status))
            .map((a) => `<button class="btn btn--sm ${a.cls}" data-action="status" data-status="${escapeHtml(a.status)}" data-id="${escapeHtml(incident._id)}">${escapeHtml(a.label)}</button>`)
            .join('');
        const profileBtn = touristId
            ? `<button class="btn btn--sm btn--outline" data-action="profile" data-tourist-id="${escapeHtml(touristId)}"><i class="fas fa-user"></i>Profile &amp; chat</button>`
            : '';
        const locate = hasLocation
            ? `<button class="btn btn--sm btn--outline" data-action="locate" data-lat="${lat}" data-lng="${lng}"><i class="fas fa-location-dot"></i>Show on map</button>`
            : '';
        return `
        <div class="alert-item ${severity}">
            <div class="alert-header">
                <h5>${escapeHtml(incident.type)} - ${escapeHtml(touristName(incident.touristId))}</h5>
                <span class="alert-severity ${severity}">${escapeHtml(incident.severity || 'Medium')}</span>
            </div>
            <p>${escapeHtml(incident.description || 'No description provided.')}</p>
            <div class="alert-meta">
                <span class="status-tag ${cssToken(incident.status)}"><i class="fas fa-circle-info"></i> ${escapeHtml(incident.status)}</span>
                <span><i class="fas fa-phone"></i> ${escapeHtml(incident.touristId?.personalInfo?.phoneNumber || 'N/A')}</span>
                <span><i class="fas fa-location-dot"></i> ${hasLocation ? `${lat.toFixed(5)}, ${lng.toFixed(5)}` : 'Location unknown'}</span>
                <span title="${escapeHtml(formatDate(incident.createdAt))}"><i class="fas fa-clock"></i> ${escapeHtml(timeAgo(incident.createdAt))}</span>
            </div>
            <div class="alert-actions">${actions}${profileBtn}${locate}</div>
        </div>`;
    };

    const fetchEmergencyAlerts = async () => {
        try {
            const { data } = await api(`/admin/incidents?status=${encodeURIComponent(incidentFilterValue)}`);
            renderIncidentSummary(data);
            emergencyList.innerHTML = data.length
                ? data.map(renderIncidentCard).join('')
                : `<div class="empty-state">${incidentFilterValue === 'open'
                    ? '<i class="fas fa-circle-check"></i> No open incidents right now.'
                    : 'No incidents to show.'}</div>`;
        } catch (error) { reportError(error); }
    };

    // --- TOURISTS ---
    const RISK_ORDER = { high: 3, medium: 2, low: 1 };
    const STATUS_ORDER = { emergency: 3, active: 2, inactive: 1 };
    const TOURIST_FILTERS = {
        all: () => true,
        emergency: (t) => t.status === 'emergency',
        high: (t) => t.riskLevel === 'high',
        active: (t) => Date.now() - new Date(t.lastActiveAt || 0).getTime() < DAY_MS,
        tracking: (t) => Boolean(t.trackingActive),
    };
    const SORTERS = {
        name: (a, b) => touristName(a).localeCompare(touristName(b)),
        status: (a, b) => (STATUS_ORDER[a.status] || 0) - (STATUS_ORDER[b.status] || 0),
        score: (a, b) => (a.safetyScore ?? -1) - (b.safetyScore ?? -1),
        lastActive: (a, b) => new Date(a.lastActiveAt || 0) - new Date(b.lastActiveAt || 0),
        risk: (a, b) => (RISK_ORDER[a.riskLevel] || 0) - (RISK_ORDER[b.riskLevel] || 0),
    };

    // Concurrent callers share one request
    const fetchTourists = () => {
        touristsRequest ||= (async () => {
            try {
                const { data } = await api('/admin/tourists');
                allTourists = data;
                touristsFetchedAt = Date.now();
                updateTouristMarkers(data);
                renderTouristsTable();
            } catch (error) {
                reportError(error);
            } finally {
                touristsRequest = null;
            }
        })();
        return touristsRequest;
    };
    const fetchTouristsIfStale = () => {
        if (Date.now() - touristsFetchedAt > 15000) fetchTourists();
    };

    const matchesSearch = (t, query) =>
        [touristName(t), t.email, t.personalInfo?.phoneNumber, t.digitalId]
            .some((value) => String(value || '').toLowerCase().includes(query));

    const scoreLevel = (score) => (score === null || score === undefined ? '' : score < 40 ? 'high' : score < 70 ? 'medium' : 'low');

    const renderTouristsTable = () => {
        touristFilterButtons.forEach((btn) => {
            const active = btn.dataset.filter === touristFilter;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', String(active));
            btn.querySelector('.count').textContent = touristsFetchedAt
                ? allTourists.filter(TOURIST_FILTERS[btn.dataset.filter]).length
                : '';
        });
        sortButtons.forEach((btn) => {
            const active = btn.dataset.sort === touristSort.key;
            btn.classList.toggle('active', active);
            btn.dataset.dir = active ? touristSort.dir : '';
            btn.closest('th').setAttribute('aria-sort', active ? (touristSort.dir === 'asc' ? 'ascending' : 'descending') : 'none');
        });

        if (!touristsFetchedAt) return; // first load still running
        if (!allTourists.length) {
            touristsTableBody.innerHTML = '<tr><td colspan="7" class="empty-state">No tourists registered yet.</td></tr>';
            return;
        }
        const query = touristSearch.value.trim().toLowerCase();
        let rows = allTourists.filter(TOURIST_FILTERS[touristFilter]);
        if (query) rows = rows.filter((t) => matchesSearch(t, query));
        if (!rows.length) {
            touristsTableBody.innerHTML = `<tr><td colspan="7" class="empty-state">No tourists match these filters.
                <button type="button" class="btn btn--outline btn--sm" data-action="clear-filters">Clear filters</button></td></tr>`;
            return;
        }
        const dir = touristSort.dir === 'asc' ? 1 : -1;
        rows = [...rows].sort((a, b) => SORTERS[touristSort.key](a, b) * dir);
        touristsTableBody.innerHTML = rows.map((t) => `
            <tr class="clickable-row" data-tourist-id="${escapeHtml(t._id)}" tabindex="0" title="Open profile">
                <td><strong>${escapeHtml(touristName(t))}</strong><div class="muted small">${escapeHtml(t.email || '')}</div></td>
                <td class="mono">${escapeHtml(t.digitalId || '')}</td>
                <td><span class="status-badge ${cssToken(t.status)}">${escapeHtml(t.status)}</span>${t.trackingActive ? ' <i class="fas fa-location-arrow tracking-icon" title="Live tracking on"></i>' : ''}</td>
                <td><span class="score-chip ${scoreLevel(t.safetyScore)}">${escapeHtml(t.safetyScore ?? 'N/A')}</span></td>
                <td title="${escapeHtml(formatDate(t.lastActiveAt))}">${escapeHtml(timeAgo(t.lastActiveAt))}</td>
                <td><span class="risk-badge ${cssToken(t.riskLevel)}">${escapeHtml(t.riskLevel)}</span></td>
                <td class="row-chevron"><i class="fas fa-chevron-right"></i></td>
            </tr>`).join('');
    };

    // --- GEOFENCES ---
    const GEOFENCE_COLORS = { safe: '#10b981', caution: '#f59e0b', danger: '#ef4444' };

    const fetchGeofences = async () => {
        try {
            const { data } = await api('/geofences');
            allGeofences = data;
            renderGeofencesOnMap(data);
            renderGeofencesInTable(data);
            renderZonesOnEditorMap();
        } catch (error) { reportError(error); }
    };

    const renderGeofencesOnMap = (geofences) => {
        if (!map) return;
        geofenceLayers.forEach((layer) => layer.remove());
        geofenceLayers = geofences.map((fence) => {
            const [longitude, latitude] = fence.location.coordinates;
            return L.circle([latitude, longitude], {
                radius: fence.radius,
                color: GEOFENCE_COLORS[fence.dangerLevel] || '#3b82f6',
                weight: 2,
                fillOpacity: 0.15,
            }).addTo(map).bindPopup(`<b>${escapeHtml(fence.name)}</b><br>${escapeHtml(fence.dangerLevel)} zone · ${escapeHtml(formatDistance(fence.radius))}`);
        });
    };

    const renderGeofencesInTable = (geofences) => {
        geofenceEls.count.textContent = `(${geofences.length})`;
        if (!geofences.length) {
            geofenceEls.table.innerHTML = '<tr><td colspan="5" class="empty-state">No zones yet. Click on the map above to create the first one.</td></tr>';
            return;
        }
        geofenceEls.table.innerHTML = geofences.map((fence) => `
            <tr>
                <td><strong>${escapeHtml(fence.name)}</strong></td>
                <td><span class="risk-badge ${cssToken(fence.dangerLevel)}">${escapeHtml(fence.dangerLevel)}</span></td>
                <td>${escapeHtml(formatDistance(fence.radius))}</td>
                <td title="${escapeHtml(formatDate(fence.updatedAt))}">${escapeHtml(timeAgo(fence.updatedAt))}</td>
                <td class="actions-col">
                    <button class="btn btn--sm btn--outline" data-action="show" data-id="${escapeHtml(fence._id)}" title="Show on map"><i class="fas fa-location-crosshairs"></i>Show</button>
                    <button class="btn btn--sm btn--outline" data-action="edit" data-id="${escapeHtml(fence._id)}"><i class="fas fa-pen"></i>Edit</button>
                    <button class="btn btn--sm btn--danger" data-action="delete" data-id="${escapeHtml(fence._id)}"><i class="fas fa-trash"></i>Delete</button>
                </td>
            </tr>`).join('');
    };

    const initGeofenceMap = () => {
        if (geofenceMap) return;
        geofenceMap = L.map('geofenceMap').setView(map ? map.getCenter() : INDIA_CENTER, map ? Math.max(map.getZoom(), 5) : 5);
        newTileLayer().addTo(geofenceMap);
        zoneLayer = L.layerGroup().addTo(geofenceMap);
        geofenceMap.on('click', (e) => setDraftCenter(e.latlng));
    };

    // Existing zones are shown for reference; clicks always place the zone being edited
    const renderZonesOnEditorMap = () => {
        if (!zoneLayer) return;
        zoneLayer.clearLayers();
        const editingId = geofenceEls.id.value;
        allGeofences.forEach((fence) => {
            if (fence._id === editingId) return; // the draft shows this one
            const [lng, lat] = fence.location.coordinates;
            L.circle([lat, lng], {
                radius: fence.radius,
                color: GEOFENCE_COLORS[fence.dangerLevel] || '#3b82f6',
                weight: 2,
                fillOpacity: 0.12,
                interactive: false,
            })
                .bindTooltip(escapeHtml(fence.name), { permanent: true, direction: 'center', className: 'zone-label' })
                .addTo(zoneLayer);
        });
    };

    const readDraft = () => ({
        lat: parseFloat(geofenceEls.latitude.value),
        lng: parseFloat(geofenceEls.longitude.value),
        radius: parseFloat(geofenceEls.radius.value),
    });

    const updateDraft = ({ zoomTo = false } = {}) => {
        if (!geofenceMap) return;
        const { lat, lng, radius } = readDraft();
        const valid = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
        if (!valid) {
            draftCircle?.remove();
            draftMarker?.remove();
            draftCircle = null;
            draftMarker = null;
            return;
        }
        const latlng = [lat, lng];
        const size = Number.isFinite(radius) && radius > 0 ? radius : 500;
        const style = { color: GEOFENCE_COLORS[draftLevel], weight: 3, dashArray: '8 6', fillOpacity: 0.2 };
        if (!draftCircle) {
            draftCircle = L.circle(latlng, { ...style, radius: size }).addTo(geofenceMap);
            draftMarker = L.marker(latlng, { draggable: true, autoPan: true, title: 'Drag to move the zone' }).addTo(geofenceMap);
            draftMarker.on('drag', (e) => draftCircle.setLatLng(e.target.getLatLng()));
            draftMarker.on('dragend', (e) => setDraftCenter(e.target.getLatLng()));
        } else {
            draftCircle.setLatLng(latlng).setRadius(size).setStyle(style);
            draftMarker.setLatLng(latlng);
        }
        if (zoomTo) geofenceMap.fitBounds(draftCircle.getBounds().pad(0.6), { maxZoom: 16 });
    };

    const setDraftCenter = ({ lat, lng }) => {
        geofenceEls.latitude.value = lat.toFixed(6);
        geofenceEls.longitude.value = lng.toFixed(6);
        geofenceEls.error.classList.add('hidden');
        // Zoomed far out, a zone of a few hundred metres is invisible: zoom in to it
        updateDraft({ zoomTo: geofenceMap.getZoom() < 11 });
        if (!geofenceEls.name.value.trim()) geofenceEls.name.focus();
    };

    const setDraftLevel = (level) => {
        draftLevel = GEOFENCE_COLORS[level] ? level : 'safe';
        geofenceEls.levelButtons.forEach((btn) => {
            const active = btn.dataset.level === draftLevel;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-checked', String(active));
        });
        updateDraft();
    };

    const setRadius = (value) => {
        geofenceEls.radius.value = value;
        geofenceEls.radiusRange.value = Math.min(Math.max(Number(value) || 0, 50), 5000);
    };

    const showGeofenceError = (message) => {
        geofenceEls.error.textContent = message;
        geofenceEls.error.classList.remove('hidden');
    };

    const setGeofenceMode = (editing) => {
        geofenceEls.title.textContent = editing ? 'Edit zone' : 'New zone';
        geofenceEls.hint.textContent = editing
            ? 'Drag the pin or click the map to move the zone.'
            : 'Click on the map to place the zone, then set its size.';
        geofenceEls.submit.innerHTML = editing
            ? '<i class="fas fa-check"></i><span>Save changes</span>'
            : '<i class="fas fa-plus"></i><span>Create zone</span>';
        geofenceEls.cancel.classList.toggle('hidden', !editing);
    };

    const resetGeofenceForm = () => {
        geofenceForm.reset();
        geofenceEls.id.value = '';
        setRadius(500);
        geofenceEls.error.classList.add('hidden');
        setGeofenceMode(false);
        setDraftLevel('safe'); // also clears the draft (no coordinates)
        renderZonesOnEditorMap();
    };

    const startEditZone = (id) => {
        const fence = allGeofences.find((f) => f._id === id);
        if (!fence) return;
        const [lng, lat] = fence.location.coordinates;
        geofenceEls.id.value = fence._id;
        geofenceEls.name.value = fence.name;
        geofenceEls.latitude.value = lat;
        geofenceEls.longitude.value = lng;
        setRadius(fence.radius);
        geofenceEls.error.classList.add('hidden');
        setGeofenceMode(true);
        renderZonesOnEditorMap();
        setDraftLevel(fence.dangerLevel);
        updateDraft({ zoomTo: true });
        geofenceEls.name.focus();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    // --- MESSAGES INBOX ---
    const updateMessagesBadge = (count) => {
        setBadge(messagesBadge, count);
        unreadStat.textContent = count;
        document.title = count ? `(${count}) ${BASE_TITLE}` : BASE_TITLE;
    };

    const fetchConversations = () => {
        if (!token) return Promise.resolve();
        conversationsRequest ||= (async () => {
            try {
                const res = await api('/admin/chats?limit=100');
                conversations = res.data;
                updateMessagesBadge(res.totalUnread || 0);
                if (currentPage === 'messages') renderConversations();
            } catch (error) {
                reportError(error);
            } finally {
                conversationsRequest = null;
            }
        })();
        return conversationsRequest;
    };
    // Many socket events can arrive at once; one request is enough
    const fetchConversationsSoon = debounce(fetchConversations, 300);

    const messagePreview = (m) => {
        if (m.sender === 'system') return `ℹ️ ${m.text}`;
        const body = m.text || '📍 Shared a location';
        return m.sender === 'admin' ? `You: ${body}` : body;
    };

    const renderConversations = () => {
        if (!conversations.length) {
            conversationList.innerHTML = `<div class="empty-state">No conversations yet. Tourists can message the control room from the Chat tab in the app,
                and you can start a chat from any tourist's profile.</div>`;
            return;
        }
        conversationList.innerHTML = conversations.map(({ tourist: t, lastMessage: m, unread }) => `
            <button type="button" class="inbox-item ${unread ? 'unread' : ''}" data-tourist-id="${escapeHtml(t.id)}">
                <span class="profile-avatar small ${cssToken(t.status)}">${escapeHtml(initials(t.name))}</span>
                <span class="inbox-body">
                    <span class="inbox-top">
                        <strong>${escapeHtml(t.name)}</strong>
                        <span class="inbox-time" title="${escapeHtml(formatDate(m.createdAt))}">${escapeHtml(timeAgo(m.createdAt))}</span>
                    </span>
                    <span class="inbox-preview">${escapeHtml(messagePreview(m))}</span>
                </span>
                ${t.status === 'emergency' ? '<span class="status-badge emergency">emergency</span>' : ''}
                ${unread ? `<span class="unread-count" title="Unread messages">${unread}</span>` : ''}
            </button>`).join('');
    };

    // --- TOURIST PROFILE ---
    const DOC_LABELS = { passport: 'Passport', aadhaar: 'Aadhaar', driving_license: 'Driving licence' };
    const NOT_AVAILABLE = '<span class="muted">N/A</span>';

    const rowText = (label, value) =>
        `<div class="detail-row"><span>${escapeHtml(label)}</span><strong>${value === null || value === undefined || value === '' ? NOT_AVAILABLE : escapeHtml(value)}</strong></div>`;
    // valueHtml must already be escaped
    const rowHtml = (label, valueHtml) => `<div class="detail-row"><span>${escapeHtml(label)}</span><strong>${valueHtml}</strong></div>`;

    const detailCard = (icon, title, rows) => `
        <div class="card detail-card">
            <div class="card__header profile-card-title"><i class="fas ${icon}"></i> ${escapeHtml(title)}</div>
            <div class="card__body">${rows.join('')}</div>
        </div>`;

    const listOrNone = (items) => (items?.length ? escapeHtml(items.join(', ')) : '<span class="muted">None recorded</span>');

    const tripStatus = ({ checkInDate, checkOutDate } = {}) => {
        if (!checkInDate && !checkOutDate) return 'N/A';
        const now = Date.now();
        if (checkInDate && now < new Date(checkInDate).getTime()) return 'Not started';
        if (checkOutDate && now > new Date(checkOutDate).getTime()) return 'Ended';
        if (!checkOutDate) return 'On trip';
        const days = Math.ceil((new Date(checkOutDate).getTime() - now) / DAY_MS);
        return `On trip · ${days} day${days === 1 ? '' : 's'} left`;
    };

    const initProfileMap = () => {
        if (profileMap) return;
        profileMap = L.map('profileMap', { scrollWheelZoom: false }).setView(INDIA_CENTER, 4);
        newTileLayer().addTo(profileMap);
    };

    const openTouristProfile = (touristId, fromPage = currentPage) => {
        if (!touristId) return;
        if (fromPage !== 'profile') profile.returnPage = fromPage;
        profile.id = String(touristId);
        profile.centered = false;
        chat.touristId = String(touristId);
        chat.messages = [];
        chat.hasMore = false;

        profileEls.header.innerHTML = '<div class="empty-state">Loading profile…</div>';
        profileEls.details.innerHTML = '';
        profileEls.locationInfo.innerHTML = '';
        profileEls.incidents.innerHTML = '';
        profileEls.incidentCount.textContent = '';
        chatEls.messages.innerHTML = '<div class="empty-state">Loading messages…</div>';
        chatEls.subtitle.textContent = '';
        chatEls.input.value = '';
        sharedLocationMarker?.remove();
        sharedLocationMarker = null;

        showPage('profile');
        initProfileMap();
        loadProfile();
        loadChat();
    };

    // Leaving the profile page: stop treating new messages from this tourist as "read"
    const leaveProfile = () => {
        profile.id = null;
        chat.touristId = null;
        chat.messages = [];
    };

    const loadProfile = async () => {
        const id = profile.id;
        if (!id) return;
        try {
            const { data } = await api(`/admin/tourists/${encodeURIComponent(id)}`);
            if (profile.id === id) renderProfile(data); // the admin may have opened someone else meanwhile
        } catch (error) {
            if (profile.id === id) profileEls.header.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
            reportError(error);
        }
    };

    const reloadProfileSoon = debounce(loadProfile, 500);

    const renderProfile = ({ tourist: t, incidents, incidentTotal, openIncidents, kyc, sensorHistory }) => {
        const name = touristName(t);
        // Kept separately so live readings can redraw just the vitals card
        profile.vitals = {
            deviceId: t.deviceId || null,
            device: t.deviceId ? { ...(t.device || {}) } : null,
            history: sensorHistory || [],
        };
        const info = t.personalInfo || {};
        const phone = info.phoneNumber;
        const coords = t.currentLocation?.coordinates || {};
        const hasLocation = Number.isFinite(coords.latitude) && Number.isFinite(coords.longitude);
        const score = Number.isFinite(t.safetyScore) ? t.safetyScore : null;
        // Same thresholds as the server's riskLevel
        const level = scoreLevel(score) || 'medium';

        chatEls.subtitle.textContent = `with ${name}`;

        profileEls.header.innerHTML = `
            <div class="profile-identity">
                <div class="profile-avatar ${cssToken(t.status)}">${escapeHtml(initials(name))}</div>
                <div>
                    <h2 class="profile-name">${escapeHtml(name)}</h2>
                    <div class="profile-sub">${escapeHtml(t.digitalId || '')}</div>
                    <div class="profile-badges">
                        <span class="status-badge ${cssToken(t.status)}">${escapeHtml(t.status || 'unknown')}</span>
                        <span class="risk-badge ${cssToken(t.riskLevel)}">${escapeHtml(t.riskLevel || 'n/a')} risk</span>
                        ${openIncidents ? `<span class="status-badge emergency">${openIncidents} open incident${openIncidents === 1 ? '' : 's'}</span>` : ''}
                        <span class="tracking-pill ${t.trackingActive ? 'on' : ''}"><i class="fas fa-location-arrow"></i> Live tracking ${t.trackingActive ? 'on' : 'off'}</span>
                    </div>
                </div>
            </div>
            <div class="profile-score">
                <div class="score-value ${level}">${score ?? 'N/A'}</div>
                <div class="score-label">Safety score</div>
                <div class="score-bar"><span class="${level}" style="width: ${score ?? 0}%"></span></div>
            </div>
            <div class="profile-actions">
                ${phone ? `<a class="btn btn--primary btn--sm" href="${escapeHtml(telHref(phone))}"><i class="fas fa-phone"></i>Call ${escapeHtml(phone)}</a>` : ''}
                ${t.email ? `<a class="btn btn--outline btn--sm" href="mailto:${escapeHtml(t.email)}"><i class="fas fa-envelope"></i>Email</a>` : ''}
                <button type="button" class="btn btn--outline btn--sm" data-action="focus-chat"><i class="fas fa-comment"></i>Message</button>
                ${hasLocation ? `<button type="button" class="btn btn--outline btn--sm" data-action="live-map" data-lat="${coords.latitude}" data-lng="${coords.longitude}"><i class="fas fa-map"></i>Show on live map</button>` : ''}
            </div>`;

        const age = ageFrom(info.dateOfBirth);
        const kycInfo = t.kycDetails || {};
        const trip = t.tripDetails || {};
        const contacts = t.emergencyContacts || [];
        const health = t.healthInfo || {};

        profileEls.details.innerHTML = [
            detailCard('fa-user', 'Personal details', [
                rowText('Full name', name),
                rowHtml('Email', t.email ? `<a href="mailto:${escapeHtml(t.email)}">${escapeHtml(t.email)}</a>` : NOT_AVAILABLE),
                rowHtml('Phone', phone ? `<a href="${escapeHtml(telHref(phone))}">${escapeHtml(phone)}</a>` : NOT_AVAILABLE),
                rowText('Date of birth', info.dateOfBirth ? `${formatDay(info.dateOfBirth)}${age !== null ? ` (age ${age})` : ''}` : null),
                rowText('Nationality', info.nationality),
                rowText('Registered', formatDay(t.createdAt)),
            ]),
            detailCard('fa-id-card', 'Identity & KYC', [
                rowText('Document', DOC_LABELS[kycInfo.documentType] || kycInfo.documentType),
                rowText('Document no.', kycInfo.documentNumber),
                rowHtml('Verified', kycInfo.verified
                    ? '<span class="status-badge active"><i class="fas fa-check"></i> Verified</span>'
                    : '<span class="status-badge inactive">Not verified</span>'),
                rowText('KYC check', kyc?.overallStatus || 'Not started'),
            ]),
            detailCard('fa-suitcase-rolling', 'Trip', [
                rowText('Check-in', formatDay(trip.checkInDate)),
                rowText('Check-out', formatDay(trip.checkOutDate)),
                rowText('Trip status', tripStatus(trip)),
                rowText('Last active', `${timeAgo(t.lastActiveAt)} (${formatDate(t.lastActiveAt)})`),
            ]),
            detailCard('fa-address-book', `Emergency contacts (${contacts.length})`, contacts.length
                ? contacts.map((c) => `
                    <div class="contact-row">
                        <div><strong>${escapeHtml(c.name)}</strong><div class="muted small">${escapeHtml(c.relationship || 'Contact')}</div></div>
                        <a class="btn btn--outline btn--sm" href="${escapeHtml(telHref(c.phoneNumber))}"><i class="fas fa-phone"></i>${escapeHtml(c.phoneNumber)}</a>
                    </div>`)
                : ['<div class="muted">No emergency contacts added yet.</div>']),
            detailCard('fa-heart-pulse', 'Medical information', [
                rowText('Blood group', health.bloodGroup || 'Not provided'),
                rowHtml('Allergies', listOrNone(health.allergies)),
                rowHtml('Medications', listOrNone(health.medications)),
                rowText('Conditions / notes', health.description || (health.hasHealthCondition ? 'Has a health condition' : 'None reported')),
            ]),
        ].join('') + renderVitalsCard();

        // Location card + mini map
        if (hasLocation) {
            const latlng = [coords.latitude, coords.longitude];
            if (!profileMarker) profileMarker = L.marker(latlng).addTo(profileMap);
            profileMarker.setLatLng(latlng)
                .bindPopup(`<b>${escapeHtml(name)}</b><br>Updated ${escapeHtml(timeAgo(t.currentLocation.timestamp))}`);
            if (!profile.centered) profileMap.setView(latlng, 14); // don't undo the admin's panning on refresh
            const accuracy = t.currentLocation.accuracy;
            profileEls.locationInfo.innerHTML = [
                rowText('Coordinates', `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`),
                rowText('Accuracy', Number.isFinite(accuracy) ? `±${Math.round(accuracy)} m` : null),
                rowText('Updated', t.currentLocation.timestamp ? `${timeAgo(t.currentLocation.timestamp)} (${formatDate(t.currentLocation.timestamp)})` : null),
                rowText('Address', t.currentLocation.address),
            ].join('');
        } else {
            profileMarker?.remove();
            profileMarker = null;
            if (!profile.centered) profileMap.setView(INDIA_CENTER, 4);
            profileEls.locationInfo.innerHTML = '<div class="muted">This tourist has not shared a location yet.</div>';
        }
        profile.centered = true;

        // Incident history
        profileEls.incidentCount.textContent = incidentTotal > incidents.length
            ? `(latest ${incidents.length} of ${incidentTotal})`
            : `(${incidentTotal})`;
        profileEls.incidents.innerHTML = incidents.length
            ? `<table class="data-table compact">
                <thead><tr><th>When</th><th>Type</th><th>Severity</th><th>Status</th><th>Details</th></tr></thead>
                <tbody>${incidents.map((i) => `
                    <tr>
                        <td title="${escapeHtml(formatDate(i.createdAt))}">${escapeHtml(timeAgo(i.createdAt))}</td>
                        <td>${escapeHtml(i.type)}</td>
                        <td><span class="alert-severity ${cssToken(i.severity)}">${escapeHtml(i.severity)}</span></td>
                        <td>${escapeHtml(i.status)}${i.assignedTo ? `<div class="muted small">${escapeHtml(i.assignedTo)}</div>` : ''}</td>
                        <td>${escapeHtml(i.description || '')}${i.resolution ? `<div class="muted small">${escapeHtml(i.resolution)}</div>` : ''}</td>
                    </tr>`).join('')}
                </tbody>
              </table>`
            : '<div class="empty-state">No incidents reported for this tourist.</div>';
    };

    // --- WEARABLE VITALS (heart rate + blood oxygen) ---
    const DEVICE_TYPE_LABELS = { ble: 'Bluetooth, via phone', wifi: 'Wi-Fi, sends directly', demo: 'Demo, simulated data' };
    // Same limits the server uses to raise alerts
    const heartRateStatus = (bpm) => (bpm < 50 ? ['Too low', 'danger'] : bpm > 140 ? ['Too high', 'danger'] : ['Normal', 'ok']);
    const spo2Status = (pct) => (pct < 90 ? ['Very low', 'danger'] : pct < 95 ? ['Low', 'warn'] : ['Normal', 'ok']);

    const sparkline = (values, color, [floor, ceiling] = []) => {
        const points = values.filter(Number.isFinite);
        if (points.length < 2) return '<div class="sparkline-empty">Trend appears after a few readings</div>';
        const low = Math.min(floor ?? Infinity, ...points);
        const high = Math.max(ceiling ?? -Infinity, ...points);
        const span = high - low || 1;
        const width = 200;
        const height = 44;
        const step = width / (points.length - 1);
        const coords = points
            .map((v, i) => `${(i * step).toFixed(1)},${(height - 4 - ((v - low) / span) * (height - 8)).toFixed(1)}`)
            .join(' ');
        return `<svg class="sparkline" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">
            <polyline fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${coords}"></polyline></svg>`;
    };

    const vitalTile = (label, value, unit, [statusText, tone], trend) => `
        <div class="vital">
            <div class="vital-label">${escapeHtml(label)}</div>
            <div class="vital-value ${Number.isFinite(value) ? tone : ''}">${Number.isFinite(value) ? escapeHtml(value) : '–'}<span>${escapeHtml(unit)}</span></div>
            <div class="vital-status ${Number.isFinite(value) ? tone : ''}">${Number.isFinite(value) ? escapeHtml(statusText) : 'No reading'}</div>
            ${trend}
        </div>`;

    const renderVitalsCard = () => {
        const vitals = profile.vitals;
        const header = (extra = '') => `<div class="card__header profile-card-title"><i class="fas fa-heart-pulse"></i> Health device ${extra}</div>`;
        if (!vitals?.deviceId) {
            return `<div class="card detail-card vitals-card" id="vitalsCard">${header()}
                <div class="card__body"><div class="muted">No smart band or watch paired. The tourist can pair one from Profile → Health device in the app.</div></div></div>`;
        }
        const { device, history } = vitals;
        const lastWith = (key) => [...history].reverse().find((r) => Number.isFinite(r[key]));
        const hrReading = lastWith('heartbeat');
        const spo2Reading = lastWith('spo2');
        const latest = history[history.length - 1];
        const typeLabel = DEVICE_TYPE_LABELS[device?.type] || 'Wearable';
        const meta = [
            latest ? `Last reading ${timeAgo(latest.timestamp)}` : 'No readings yet',
            Number.isFinite(device?.battery) ? `Battery ${device.battery}%` : '',
            device?.pairedAt ? `Paired ${formatDay(device.pairedAt)}` : '',
            `ID ${vitals.deviceId}`,
        ].filter(Boolean);
        return `
        <div class="card detail-card vitals-card" id="vitalsCard">
            ${header(`<span class="muted small">· ${escapeHtml(device?.name || 'Wearable')} (${escapeHtml(typeLabel)})</span>`)}
            <div class="card__body">
                <div class="vitals-grid">
                    ${vitalTile('Heart rate', hrReading?.heartbeat, 'BPM', heartRateStatus(hrReading?.heartbeat), sparkline(history.map((r) => r.heartbeat), '#ef4444'))}
                    ${vitalTile('Blood oxygen', spo2Reading?.spo2, '%', spo2Status(spo2Reading?.spo2), sparkline(history.map((r) => r.spo2), '#21808d', [85, 100]))}
                </div>
                ${latest?.crash ? '<div class="vital-alert"><i class="fas fa-triangle-exclamation"></i> Possible crash or fall reported by the device</div>' : ''}
                <div class="vital-meta">${meta.map((item) => `<span>${escapeHtml(item)}</span>`).join(' · ')}</div>
            </div>
        </div>`;
    };

    const redrawVitalsCard = () => {
        const el = $('vitalsCard');
        if (el) el.outerHTML = renderVitalsCard();
    };

    const showSharedLocation = (lat, lng, time) => {
        if (!profileMap || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
        const latlng = [lat, lng];
        if (!sharedLocationMarker) {
            sharedLocationMarker = L.circleMarker(latlng, { radius: 9, color: '#e67e22', fillOpacity: 0.85 }).addTo(profileMap);
        }
        sharedLocationMarker.setLatLng(latlng)
            .bindPopup(`<b>Location shared in chat</b><br>${escapeHtml(formatDate(time))}`)
            .openPopup();
        profileMap.setView(latlng, 16);
        $('profileMap').scrollIntoView({ behavior: 'smooth', block: 'center' });
    };

    // --- CHAT (inside the profile page) ---
    const isChatVisible = () => currentPage === 'profile' && document.visibilityState === 'visible';

    const loadChat = async () => {
        const id = chat.touristId;
        if (!id) return;
        try {
            const res = await api(`/admin/chats/${encodeURIComponent(id)}/messages?limit=50`);
            if (chat.touristId !== id) return;
            chat.messages = res.data;
            chat.hasMore = res.hasMore;
            renderChat({ scrollToBottom: true });
            markChatRead();
        } catch (error) {
            if (chat.touristId === id) chatEls.messages.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
            reportError(error);
        }
    };

    const loadOlderMessages = async () => {
        const id = chat.touristId;
        if (!id || chat.loadingOlder || !chat.hasMore || !chat.messages.length) return;
        chat.loadingOlder = true;
        const previousHeight = chatEls.messages.scrollHeight;
        try {
            const res = await api(`/admin/chats/${encodeURIComponent(id)}/messages?limit=50&before=${encodeURIComponent(chat.messages[0]._id)}`);
            if (chat.touristId !== id) return;
            chat.messages = [...res.data, ...chat.messages];
            chat.hasMore = res.hasMore;
            renderChat();
            // Keep the messages the admin was looking at in place
            chatEls.messages.scrollTop = chatEls.messages.scrollHeight - previousHeight;
        } catch (error) {
            reportError(error);
        } finally {
            chat.loadingOlder = false;
        }
    };

    const markChatRead = async () => {
        const id = chat.touristId;
        if (!id || !isChatVisible()) return;
        if (!chat.messages.some((m) => m.sender === 'tourist' && !m.readAt)) return;
        try {
            await api(`/admin/chats/${encodeURIComponent(id)}/read`, { method: 'POST' });
            const now = new Date().toISOString();
            chat.messages.forEach((m) => { if (m.sender === 'tourist' && !m.readAt) m.readAt = now; });
            fetchConversationsSoon(); // updates the unread badge
        } catch (error) { reportError(error); }
    };

    const renderChatMessage = (m, showSeen) => {
        if (m.sender === 'system') {
            return `<div class="chat-system"><i class="fas fa-circle-info"></i> ${escapeHtml(m.text)}<span>${escapeHtml(formatClock(m.createdAt))}</span></div>`;
        }
        const outgoing = m.sender === 'admin';
        const lat = Number(m.location?.latitude);
        const lng = Number(m.location?.longitude);
        const location = m.location
            ? `<div class="chat-location">
                    <div><i class="fas fa-location-dot"></i> <strong>Shared location</strong></div>
                    <div class="muted small">${lat.toFixed(5)}, ${lng.toFixed(5)}</div>
                    <button type="button" class="btn btn--sm btn--outline" data-action="show-shared-location" data-lat="${lat}" data-lng="${lng}" data-time="${escapeHtml(m.createdAt)}">Show on map</button>
               </div>`
            : '';
        const meta = [
            formatClock(m.createdAt),
            outgoing && m.senderName ? escapeHtml(m.senderName) : '',
            showSeen ? '<i class="fas fa-check-double"></i> Seen' : '',
        ].filter(Boolean).join(' · ');
        return `
            <div class="chat-message ${outgoing ? 'outgoing' : 'incoming'}">
                <div class="chat-bubble">${m.text ? `<div class="chat-text">${escapeHtml(m.text)}</div>` : ''}${location}</div>
                <div class="chat-meta">${meta}</div>
            </div>`;
    };

    const renderChat = ({ scrollToBottom = false } = {}) => {
        const el = chatEls.messages;
        const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        if (!chat.messages.length) {
            el.innerHTML = `<div class="empty-state chat-empty"><i class="fas fa-comments"></i>
                <p>No messages yet. Say hello - the tourist sees your message instantly in the app.</p></div>`;
            return;
        }
        // "Seen" goes under the newest control-room message the tourist has read
        const lastSeenId = [...chat.messages].reverse().find((m) => m.sender === 'admin' && m.readAt)?._id;
        const parts = chat.hasMore
            ? ['<div class="chat-load-more"><button type="button" class="btn btn--outline btn--sm" data-action="load-older">Load earlier messages</button></div>']
            : [];
        let lastDay = '';
        chat.messages.forEach((m) => {
            const day = dayLabel(m.createdAt);
            if (day !== lastDay) {
                parts.push(`<div class="chat-day">${escapeHtml(day)}</div>`);
                lastDay = day;
            }
            parts.push(renderChatMessage(m, m._id === lastSeenId));
        });
        el.innerHTML = parts.join('');
        if (scrollToBottom || nearBottom) el.scrollTop = el.scrollHeight;
    };

    // Adds a message once, whether it arrives from the HTTP response or the socket
    const addChatMessage = (message, { scroll = false } = {}) => {
        if (chat.messages.some((m) => m._id === message._id)) return;
        chat.messages.push(message);
        renderChat({ scrollToBottom: scroll });
    };

    const sendChatMessage = async (text) => {
        const id = chat.touristId;
        const body = text.trim();
        if (!id || !body) return false;
        chatEls.sendBtn.disabled = true;
        try {
            const { data } = await api(`/admin/chats/${encodeURIComponent(id)}/messages`, {
                method: 'POST',
                body: JSON.stringify({ text: body }),
            });
            if (chat.touristId === id) addChatMessage(data, { scroll: true });
            fetchConversationsSoon();
            return true;
        } catch (error) {
            reportError(error);
            return false;
        } finally {
            chatEls.sendBtn.disabled = false;
        }
    };

    // --- ANALYTICS (Chart.js is downloaded the first time this page opens) ---
    let chartJsPromise = null;
    const loadChartJs = () => {
        if (window.Chart) return Promise.resolve(window.Chart);
        chartJsPromise ||= new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js';
            script.onload = () => resolve(window.Chart);
            script.onerror = () => {
                chartJsPromise = null;
                script.remove();
                reject(new Error('Could not load the charts library. Check the internet connection.'));
            };
            document.head.appendChild(script);
        });
        return chartJsPromise;
    };

    const kpiCard = (icon, value, label) => `
        <div class="kpi-card">
            <i class="fas ${icon}"></i>
            <div><div class="kpi-value">${escapeHtml(value)}</div><div class="kpi-label">${escapeHtml(label)}</div></div>
        </div>`;

    const shortDate = (isoDay) => new Date(`${isoDay}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

    const upsertChart = (key, canvasId, config) => {
        if (charts[key]) {
            charts[key].data.labels = config.data.labels;
            config.data.datasets.forEach((ds, i) => { charts[key].data.datasets[i].data = ds.data; });
            charts[key].update();
        } else {
            charts[key] = new window.Chart($(canvasId), config);
        }
    };

    const loadAnalytics = async () => {
        try {
            const [, { data }] = await Promise.all([loadChartJs(), api('/admin/analytics')]);
            updateChartTheme();

            const trend = data.incidentTrend;
            const total = trend.reduce((sum, d) => sum + d.count, 0);
            const busiest = trend.reduce((best, d) => (d.count > best.count ? d : best), { count: 0 });
            const topType = data.incidentsByType[0];
            const risk = data.riskDistribution;
            const touristTotal = risk.low + risk.medium + risk.high;
            $('analyticsKpis').innerHTML = [
                kpiCard('fa-triangle-exclamation', total, 'Incidents in 14 days'),
                kpiCard('fa-calendar-day', busiest.count, busiest.count ? `Busiest day · ${shortDate(busiest.date)}` : 'Busiest day'),
                kpiCard('fa-tags', topType ? topType.count : 0, topType ? `Most common · ${topType.type}` : 'Most common type'),
                kpiCard('fa-shield-halved', `${touristTotal ? Math.round((risk.high / touristTotal) * 100) : 0}%`, 'Tourists at high risk'),
            ].join('');

            upsertChart('trend', 'emergencyChart', {
                type: 'line',
                data: {
                    labels: trend.map((d) => shortDate(d.date)),
                    datasets: [{ label: 'Incidents', data: trend.map((d) => d.count), borderColor: '#ef4444', backgroundColor: 'rgba(239, 68, 68, 0.12)', fill: true, tension: 0.3 }],
                },
                options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } },
            });
            upsertChart('risk', 'riskChart', {
                type: 'doughnut',
                data: {
                    labels: ['Low risk', 'Medium risk', 'High risk'],
                    datasets: [{ data: [risk.low, risk.medium, risk.high], backgroundColor: ['#14b8a6', '#f59e0b', '#ef4444'], borderWidth: 0 }],
                },
                options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } },
            });
            upsertChart('types', 'typeChart', {
                type: 'bar',
                data: {
                    labels: data.incidentsByType.map((t) => t.type),
                    datasets: [{ label: 'Incidents', data: data.incidentsByType.map((t) => t.count), backgroundColor: '#21808d', borderRadius: 6 }],
                },
                options: {
                    indexAxis: 'y',
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: { x: { beginAtZero: true, ticks: { precision: 0 } } },
                },
            });
        } catch (error) { reportError(error); }
    };

    // --- SETTINGS ---
    const updateNotifyUi = () => {
        const { notifyBtn, notifyStatus } = settingsEls;
        if (!notificationsSupported()) {
            notifyStatus.textContent = 'This browser does not support desktop notifications.';
            notifyBtn.disabled = true;
            return;
        }
        notifyBtn.disabled = false;
        if (Notification.permission === 'denied') {
            notifyStatus.textContent = 'Blocked by the browser. Allow notifications for this site in the browser settings.';
            notifyBtn.disabled = true;
            notifyBtn.textContent = 'Blocked';
        } else if (Notification.permission === 'granted' && settings.desktopNotify) {
            notifyStatus.textContent = 'On - you are notified even when this tab is in the background.';
            notifyBtn.textContent = 'Turn off';
        } else {
            notifyStatus.textContent = 'Get notified even when this tab is in the background.';
            notifyBtn.textContent = 'Enable';
        }
    };

    const syncSettingsUi = () => {
        settingsEls.themeButtons.forEach((btn) => {
            const active = btn.dataset.theme === settings.theme;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-checked', String(active));
        });
        settingsEls.soundIncidents.checked = settings.soundIncidents;
        settingsEls.soundMessages.checked = settings.soundMessages;
        settingsEls.refreshInterval.value = String(settings.refreshSeconds);
        updateNotifyUi();
    };

    // --- REAL-TIME ---
    const connectSocket = () => {
        if (socket || typeof io === 'undefined') return;
        setConnection('connecting');
        socket = io({ auth: { token } });

        let wasConnected = false;
        socket.on('connect', () => {
            setConnection('live');
            if (wasConnected) refreshSoon(); // catch up on anything missed while offline
            wasConnected = true;
        });
        socket.on('disconnect', () => setConnection('offline'));
        socket.io.on('reconnect_attempt', () => setConnection('connecting'));

        socket.on('incident-created', ({ incident, tourist } = {}) => {
            if (!incident) return;
            alertNewIncident(incident, tourist);
            refreshSoon();
        });
        socket.on('emergency-resolved', ({ name } = {}) => {
            showToast(`✅ ${name} marked themselves safe`, 'success');
            refreshSoon();
        });
        socket.on('geofences-updated', fetchGeofences);
        socket.on('incident-updated', ({ incident } = {}) => {
            fetchDashboardData();
            if (currentPage === 'emergency') fetchEmergencyAlerts();
            if (incident && profile.id === String(incident.touristId)) loadProfile();
        });

        socket.on('chat-message', ({ message, tourist } = {}) => {
            if (!message) return;
            const openHere = chat.touristId === String(message.touristId);
            if (openHere) {
                addChatMessage(message, { scroll: message.sender !== 'tourist' });
                if (message.sender === 'tourist') markChatRead();
            }
            if (message.sender === 'tourist' && !(openHere && isChatVisible())) {
                const open = () => openTouristProfile(message.touristId);
                const preview = message.text || '📍 shared a location';
                showToast(`💬 ${tourist?.name || 'Tourist'}: ${preview}`, 'info', 8000, open);
                if (settings.soundMessages) playSound('message');
                notifyDesktop(`💬 ${tourist?.name || 'Tourist'}`, preview, open);
            }
            fetchConversationsSoon();
        });

        // Wearable readings: redraw the vitals card of the open profile (no full reload)
        socket.on('sensor-update', (reading = {}) => {
            const touristId = String(reading.touristId || reading.userId || '');
            if (!profile.id || profile.id !== touristId) return;
            // The tourist paired (or swapped) a device while this profile is open: reload once to show it
            if (!profile.vitals?.deviceId || (reading.deviceId && reading.deviceId !== profile.vitals.deviceId)) {
                reloadProfileSoon();
                return;
            }
            profile.vitals.history = [...profile.vitals.history, {
                heartbeat: reading.heartbeat ?? undefined,
                spo2: reading.spo2 ?? undefined,
                battery: reading.battery ?? undefined,
                crash: reading.crash,
                emergencyTriggered: reading.emergency,
                timestamp: reading.timestamp,
            }].slice(-30);
            if (profile.vitals.device) {
                profile.vitals.device.lastSeenAt = reading.timestamp;
                if (Number.isFinite(reading.battery)) profile.vitals.device.battery = reading.battery;
            }
            redrawVitalsCard();
        });

        socket.on('chat-read', ({ touristId, reader } = {}) => {
            // The tourist opened the chat: show "Seen" under our messages
            if (reader === 'tourist' && chat.touristId === String(touristId)) {
                const now = new Date().toISOString();
                chat.messages.forEach((m) => { if (m.sender !== 'tourist' && !m.readAt) m.readAt = now; });
                renderChat();
            }
            if (reader === 'admin') fetchConversationsSoon(); // e.g. read in another dashboard tab
        });
    };

    // --- EVENT LISTENERS ---
    // Login
    const setLoginBusy = (busy) => {
        loginBtn.disabled = busy;
        loginBtn.querySelector('span').textContent = busy ? 'Signing in…' : 'Sign in';
    };

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        loginError.classList.add('hidden');
        setLoginBusy(true);
        try {
            let res;
            try {
                res = await fetch(`${API_URL}/admin/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: $('username').value.trim(), password: $('password').value }),
                });
            } catch {
                throw new Error('Cannot reach the server. Check that the backend is running.');
            }
            const body = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(res.status === 401 ? 'Wrong username or password. Please try again.' : body.error || 'Login failed');
            }
            token = body.data.token;
            localStorage.setItem('adminToken', token);
            loginForm.reset();
            showDashboard();
        } catch (error) {
            loginError.textContent = error.message;
            loginError.classList.remove('hidden');
            $('password').select();
        } finally {
            setLoginBusy(false);
        }
    });

    $('togglePassword').addEventListener('click', (e) => {
        const input = $('password');
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        const btn = e.currentTarget;
        btn.innerHTML = `<i class="fas ${show ? 'fa-eye-slash' : 'fa-eye'}"></i>`;
        btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
        btn.title = btn.getAttribute('aria-label');
        input.focus();
    });

    // Navigation
    sidebarMenuItems.forEach((item) => item.addEventListener('click', () => {
        showPage(item.dataset.page);
        setSidebarOpen(false);
    }));
    sidebarToggle.addEventListener('click', () => setSidebarOpen(!sidebar.classList.contains('open')));
    sidebarBackdrop.addEventListener('click', () => setSidebarOpen(false));
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') setSidebarOpen(false);
    });

    // Dashboard cards and "View all" buttons
    document.querySelectorAll('[data-goto]').forEach((el) => el.addEventListener('click', () => {
        if (el.dataset.filter) {
            touristFilter = el.dataset.filter;
            touristSearch.value = '';
        }
        showPage(el.dataset.goto);
    }));

    $('fitMapBtn').addEventListener('click', fitMapToTourists);

    const openFromActivity = (e) => {
        const item = e.target.closest('[data-tourist-id]');
        if (item) openTouristProfile(item.dataset.touristId, 'dashboard');
    };
    activityList.addEventListener('click', openFromActivity);
    activityList.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openFromActivity(e);
        }
    });

    // Emergency alerts
    incidentFilter.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-value]');
        if (!btn) return;
        incidentFilterValue = btn.dataset.value;
        incidentFilter.querySelectorAll('[data-value]').forEach((b) => b.classList.toggle('active', b === btn));
        emergencyList.innerHTML = '<div class="empty-state">Loading…</div>';
        fetchEmergencyAlerts();
    });

    emergencyList.addEventListener('click', async (e) => {
        const target = e.target.closest('button[data-action]');
        if (!target) return;

        if (target.dataset.action === 'locate') {
            showPage('dashboard');
            map.invalidateSize(); // the map was hidden, so its size is stale
            map.setView([parseFloat(target.dataset.lat), parseFloat(target.dataset.lng)], 15);
            return;
        }

        if (target.dataset.action === 'profile') {
            openTouristProfile(target.dataset.touristId, 'emergency');
            return;
        }

        if (target.dataset.action === 'status') {
            const { status } = target.dataset;
            if (status === 'False Alarm' && !confirm('Close this incident as a false alarm? The tourist is told in their chat.')) return;
            target.disabled = true;
            try {
                await api(`/admin/incidents/${encodeURIComponent(target.dataset.id)}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ status }),
                });
                showToast(`Incident marked ${status}`, 'success');
                fetchEmergencyAlerts();
                fetchDashboardData();
                fetchTourists();
            } catch (error) {
                reportError(error);
                target.disabled = false;
            }
        }
    });

    // Tourists
    touristSearch.addEventListener('input', debounce(renderTouristsTable, 150));
    $('touristFilters').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-filter]');
        if (!btn) return;
        touristFilter = btn.dataset.filter;
        renderTouristsTable();
    });
    sortButtons.forEach((btn) => btn.addEventListener('click', () => {
        const key = btn.dataset.sort;
        touristSort = touristSort.key === key
            ? { key, dir: touristSort.dir === 'asc' ? 'desc' : 'asc' }
            : { key, dir: key === 'name' ? 'asc' : 'desc' };
        renderTouristsTable();
    }));

    const openRowProfile = (row) => openTouristProfile(row.dataset.touristId, 'tourists');
    touristsTableBody.addEventListener('click', (e) => {
        if (e.target.closest('[data-action="clear-filters"]')) {
            touristFilter = 'all';
            touristSearch.value = '';
            renderTouristsTable();
            return;
        }
        const row = e.target.closest('tr[data-tourist-id]');
        if (row) openRowProfile(row);
    });
    touristsTableBody.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const row = e.target.closest('tr[data-tourist-id]');
        if (!row) return;
        e.preventDefault();
        openRowProfile(row);
    });

    // Geofence editor
    geofenceEls.levelButtons.forEach((btn) => btn.addEventListener('click', () => setDraftLevel(btn.dataset.level)));
    geofenceEls.radiusRange.addEventListener('input', () => {
        geofenceEls.radius.value = geofenceEls.radiusRange.value;
        updateDraft();
    });
    geofenceEls.radius.addEventListener('input', () => {
        setRadius(geofenceEls.radius.value);
        updateDraft();
    });
    [geofenceEls.latitude, geofenceEls.longitude].forEach((input) => {
        input.addEventListener('input', () => updateDraft());
        input.addEventListener('change', () => updateDraft({ zoomTo: true }));
    });
    geofenceEls.cancel.addEventListener('click', resetGeofenceForm);

    geofenceForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = geofenceEls.name.value.trim();
        const { lat, lng, radius } = readDraft();
        const problem = !name
            ? 'Give the zone a name.'
            : !Number.isFinite(lat) || !Number.isFinite(lng)
                ? 'Click on the map to choose where the zone is.'
                : !(radius >= 1 && radius <= 100000)
                    ? 'The radius must be between 1 and 100,000 metres.'
                    : '';
        if (problem) {
            showGeofenceError(problem);
            return;
        }
        const id = geofenceEls.id.value;
        geofenceEls.submit.disabled = true;
        try {
            await api(id ? `/geofences/${encodeURIComponent(id)}` : '/geofences', {
                method: id ? 'PUT' : 'POST',
                body: JSON.stringify({ name, latitude: lat, longitude: lng, radius, dangerLevel: draftLevel }),
            });
            showToast(id ? `Zone "${name}" updated` : `Zone "${name}" created`, 'success');
            resetGeofenceForm();
            fetchGeofences();
        } catch (error) {
            if (error instanceof NetworkError || error instanceof AuthError) reportError(error);
            else showGeofenceError(error.message);
        } finally {
            geofenceEls.submit.disabled = false;
        }
    });

    geofenceEls.table.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const fence = allGeofences.find((f) => f._id === btn.dataset.id);
        if (!fence) return;
        const [lng, lat] = fence.location.coordinates;

        if (btn.dataset.action === 'show') {
            geofenceMap.fitBounds(L.latLng(lat, lng).toBounds(fence.radius * 2.6), { maxZoom: 16 });
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        if (btn.dataset.action === 'edit') startEditZone(fence._id);
        if (btn.dataset.action === 'delete') {
            if (!confirm(`Delete the zone "${fence.name}"? Tourists will no longer be warned about it.`)) return;
            btn.disabled = true;
            try {
                await api(`/geofences/${encodeURIComponent(fence._id)}`, { method: 'DELETE' });
                showToast(`Zone "${fence.name}" deleted`, 'success');
                if (geofenceEls.id.value === fence._id) resetGeofenceForm();
                fetchGeofences();
            } catch (error) {
                reportError(error);
                btn.disabled = false;
            }
        }
    });

    // Messages inbox
    conversationList.addEventListener('click', (e) => {
        const item = e.target.closest('[data-tourist-id]');
        if (item) openTouristProfile(item.dataset.touristId, 'messages');
    });

    // Profile page
    $('profileBackBtn').addEventListener('click', () => showPage(profile.returnPage || 'tourists'));
    $('profileRefreshBtn').addEventListener('click', () => {
        loadProfile();
        loadChat();
    });

    profileEls.header.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        if (btn.dataset.action === 'focus-chat') chatEls.input.focus();
        if (btn.dataset.action === 'live-map') {
            const latlng = [parseFloat(btn.dataset.lat), parseFloat(btn.dataset.lng)];
            showPage('dashboard');
            map.invalidateSize(); // the map was hidden, so its size is stale
            map.setView(latlng, 15);
        }
    });

    chatEls.messages.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        if (btn.dataset.action === 'load-older') loadOlderMessages();
        if (btn.dataset.action === 'show-shared-location') {
            showSharedLocation(parseFloat(btn.dataset.lat), parseFloat(btn.dataset.lng), btn.dataset.time);
        }
    });

    chatEls.form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const text = chatEls.input.value;
        const sent = await sendChatMessage(text);
        // Only clear what was sent (the admin may have kept typing)
        if (sent && chatEls.input.value === text) chatEls.input.value = '';
        chatEls.input.focus();
    });

    chatEls.input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
            e.preventDefault();
            chatEls.form.requestSubmit();
        }
    });

    // Quick replies fill the box so the admin can still edit before sending
    chatEls.quickReplies.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-reply]');
        if (!chip) return;
        chatEls.input.value = chip.dataset.reply;
        chatEls.input.focus();
    });

    // Settings
    settingsEls.themeButtons.forEach((btn) => btn.addEventListener('click', () => {
        settings.theme = btn.dataset.theme;
        saveSettings();
        applyTheme(settings.theme);
        syncSettingsUi();
    }));
    settingsEls.soundIncidents.addEventListener('change', () => {
        settings.soundIncidents = settingsEls.soundIncidents.checked;
        saveSettings();
    });
    settingsEls.soundMessages.addEventListener('change', () => {
        settings.soundMessages = settingsEls.soundMessages.checked;
        saveSettings();
    });
    settingsEls.refreshInterval.addEventListener('change', () => {
        settings.refreshSeconds = Number(settingsEls.refreshInterval.value) || 0;
        saveSettings();
        scheduleRefresh();
        showToast(settings.refreshSeconds ? `Auto-refresh every ${settings.refreshSeconds} seconds` : 'Auto-refresh off (live updates still arrive)', 'success');
    });
    settingsEls.notifyBtn.addEventListener('click', async () => {
        if (settings.desktopNotify && Notification.permission === 'granted') {
            settings.desktopNotify = false;
        } else {
            settings.desktopNotify = (await Notification.requestPermission()) === 'granted';
        }
        saveSettings();
        updateNotifyUi();
    });
    $('testAlertBtn').addEventListener('click', () => {
        unlockAudio();
        playSound('incident');
        showToast('🔔 Test alert - new incidents look and sound like this', 'emergency', 6000);
        notifyDesktop('🔔 Test notification', 'Desktop notifications are working.', null, { force: true });
    });
    $('settingsLogoutBtn').addEventListener('click', handleLogout);
    $('logoutBtn').addEventListener('click', handleLogout);

    // Coming back to the tab: catch up right away (polling pauses while hidden)
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible' || !token) return;
        refreshAll();
        markChatRead();
    });

    // --- STARTUP ---
    applyTheme(settings.theme);
    token = localStorage.getItem('adminToken');
    const { exp } = token ? tokenPayload(token) : {};
    if (token && (!exp || exp * 1000 > Date.now())) {
        showDashboard();
    } else {
        token = null;
        localStorage.removeItem('adminToken');
        showLogin();
    }
});
