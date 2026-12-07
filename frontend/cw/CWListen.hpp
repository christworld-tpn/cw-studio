#pragma once
// CW Studio: offline listening for CW Scripture. The light speech engine (Vosk) runs inside CW Studio,
// listens to the chosen microphone, and sends what it hears to the CW Scripture panel through the built-in link.
void CWListenInit();
void CWListenShutdown();

// the CW Scripture panel can ask CW Studio to open or close the big Look editor window
extern void (*CWOpenLookEditorFn)();
extern void (*CWCloseLookEditorFn)();
