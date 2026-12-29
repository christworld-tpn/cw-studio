#pragma once
// CW Studio: control CW Scripture from a phone on the same Wi-Fi. A tiny web page inside CW Studio, opened by
// scanning the square code in the panel. Only a phone that has the code's secret key can use it.
void CWPhoneInit(void *vendor);
void CWPhoneShutdown();
