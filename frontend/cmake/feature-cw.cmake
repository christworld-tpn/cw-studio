# CW Studio additions: live scene and camera pictures, Self mode, and offline listening.
# The listening engine (Vosk) is loaded at run time from data/obs-studio/cw-vosk, so nothing extra is linked here.
target_sources(obs-studio PRIVATE cw/CWSceneStrip.cpp cw/CWSceneStrip.hpp cw/CWListen.cpp cw/CWListen.hpp cw/CWLive.cpp cw/CWLive.hpp cw/CWExtras.hpp cw/CWUpdate.cpp cw/CWRecord.cpp cw/CWPhone.cpp cw/CWPhone.hpp cw/CWPush.cpp cw/CWPush.hpp)
target_include_directories(obs-studio PRIVATE "${CMAKE_SOURCE_DIR}/plugins/obs-websocket/lib")

if(MSVC)
  set_source_files_properties(cw/CWSceneStrip.cpp cw/CWListen.cpp cw/CWLive.cpp cw/CWUpdate.cpp cw/CWRecord.cpp cw/CWPhone.cpp cw/CWPush.cpp PROPERTIES COMPILE_OPTIONS "/WX-")
endif()
