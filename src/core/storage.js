
// Preferences, legacy lesson notes and attendance only.

const NAMESPACE = "1a:";

const storage = (() => {
    const cache = new Map();
    let persistent = true;

    const key = (name) => NAMESPACE + name;

    try {
        const probe = key("storage-probe");
        window.localStorage.setItem(probe, "1");
        window.localStorage.removeItem(probe);
    } catch {
        persistent = false;
    }

    function updateStatus() {
        const status = document.getElementById("storage-status");

        if (!status) return;

        status.hidden = persistent;
        status.textContent = persistent
            ? "Данные сохраняются на устройстве. Создавайте резервные копии."
            : "Настройки могут быть доступны только в текущем сеансе. Сохраните копию.";
    }

    return {
        get persistent() {
            return persistent;
        },

        getItem(name) {
            if (cache.has(name)) {
                return cache.get(name);
            }

            try {
                return window.localStorage.getItem(key(name));
            } catch {
                persistent = false;
                return null;
            }
        },

        setItem(name, value) {
            const data = String(value);

            cache.set(name, data);

            try {
                window.localStorage.setItem(key(name), data);
            } catch {
                persistent = false;
            }

            updateStatus();
        }
    };
})();

export { storage };

