#pragma once
// CW Studio: offline listening for CW Scripture. The speech engine (whisper.cpp) runs inside CW Studio,
// listens to the chosen microphone, and sends what it hears to the CW Scripture panel through the built-in link.
void CWListenInit();
void CWListenShutdown();
