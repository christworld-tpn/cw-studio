# CW Studio additions: live scene pictures under Preview/Live, and offline listening (whisper.cpp)
include(FetchContent)

set(CMAKE_POLICY_DEFAULT_CMP0077 NEW)
set(_cw_bsl ${BUILD_SHARED_LIBS})
set(_cw_wae ${CMAKE_COMPILE_WARNING_AS_ERROR})
set(BUILD_SHARED_LIBS OFF)
set(CMAKE_COMPILE_WARNING_AS_ERROR OFF)
set(WHISPER_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_SERVER OFF CACHE BOOL "" FORCE)
set(GGML_NATIVE OFF CACHE BOOL "" FORCE)
set(GGML_AVX ON CACHE BOOL "" FORCE)
set(GGML_AVX2 ON CACHE BOOL "" FORCE)
set(GGML_FMA ON CACHE BOOL "" FORCE)
set(GGML_F16C ON CACHE BOOL "" FORCE)
set(GGML_OPENMP OFF CACHE BOOL "" FORCE)
set(GGML_CCACHE OFF CACHE BOOL "" FORCE)
set(GGML_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(GGML_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)

FetchContent_Declare(
  whisper
  GIT_REPOSITORY https://github.com/ggml-org/whisper.cpp.git
  GIT_TAG v1.7.4
  GIT_SHALLOW TRUE
  EXCLUDE_FROM_ALL
)
# the speech engine is plain (non-wide-text) Windows code: build it without UNICODE
get_directory_property(_cw_defs COMPILE_DEFINITIONS)
set(_cw_defs_engine ${_cw_defs})
list(REMOVE_ITEM _cw_defs_engine UNICODE _UNICODE)
set_directory_properties(PROPERTIES COMPILE_DEFINITIONS "${_cw_defs_engine}")
FetchContent_MakeAvailable(whisper)
set_directory_properties(PROPERTIES COMPILE_DEFINITIONS "${_cw_defs}")

set(BUILD_SHARED_LIBS ${_cw_bsl})
set(CMAKE_COMPILE_WARNING_AS_ERROR ${_cw_wae})

target_sources(obs-studio PRIVATE cw/CWSceneStrip.cpp cw/CWSceneStrip.hpp cw/CWListen.cpp cw/CWListen.hpp)
target_include_directories(obs-studio PRIVATE "${CMAKE_SOURCE_DIR}/plugins/obs-websocket/lib")
target_link_libraries(obs-studio PRIVATE whisper)

if(MSVC)
  set_source_files_properties(cw/CWSceneStrip.cpp cw/CWListen.cpp PROPERTIES COMPILE_OPTIONS "/WX-")
  target_link_options(obs-studio PRIVATE /WX:NO)
endif()
