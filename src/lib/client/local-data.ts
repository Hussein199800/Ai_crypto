/** قراءة وكتابة بيانات المستخدم المحفوظة في المتصفح، مع إشعار بقية الصفحة والنوافذ المفتوحة */
export function readLocal(key: string): unknown {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

/** يعيد false عند امتلاء التخزين أو منعه، وتبقى القيمة السابقة كما هي */
export function writeLocal(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(key));
  return true;
}

export function onLocalChange(key: string, listener: () => void): () => void {
  const other = (e: StorageEvent) => {
    if (e.key === key || e.key === null) listener();
  };
  window.addEventListener(key, listener);
  window.addEventListener("storage", other);
  return () => {
    window.removeEventListener(key, listener);
    window.removeEventListener("storage", other);
  };
}

/** يقبل الأرقام العربية والفارسية والفاصلة العشرية «٫» وفواصل الآلاف. يعيد null لغير الأرقام. */
export function parseAmount(text: string): number | null {
  const s = text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/٫/g, ".")
    .replace(/[٬,\s]/g, "");
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
