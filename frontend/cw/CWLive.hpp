#pragma once
// CW Studio: live to the CCW Studios app with no outside video service.
// CW Studio streams to its own small receiver (FFmpeg), which keeps the original picture as it is and adds
// 480p and 360p copies for weak phone data. A tiny web server inside CW Studio hands the pieces to a free
// Cloudflare tunnel, and the CCW Studios server passes them to viewers (Cloudflare keeps copies, so the church
// uploads only one stream). It can run on the computer that runs the service, or on a second computer.
void CWLiveInit();
void CWLiveShutdown();
