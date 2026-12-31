// Applies the admin's saved theme before the page is drawn, so there is no light/dark flash.
// (Loaded in <head> without defer on purpose; app.js changes the theme later from Settings.)
(function () {
    try {
        var theme = JSON.parse(localStorage.getItem('stsAdminSettings') || '{}').theme;
        if (theme === 'light' || theme === 'dark') document.documentElement.setAttribute('data-color-scheme', theme);
    } catch (e) {
        /* bad JSON in storage: just use the system theme */
    }
})();
