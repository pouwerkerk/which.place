function privacySignals() {
  const signals = [];
  if (navigator.doNotTrack === "1") signals.push("Do Not Track");
  if ("globalPrivacyControl" in navigator && navigator.globalPrivacyControl)
    signals.push("Global Privacy Control");
  return signals.join(" and ");
}

export const sharingBlockedBy =
  typeof navigator === "undefined" ? "" : privacySignals();
