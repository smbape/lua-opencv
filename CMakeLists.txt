cmake_minimum_required(VERSION 3.25)

project(opencv_lua LANGUAGES C CXX)

if(WITH_LUA_ROCKS)
    # We want to control what goes into the rock.
    # We have no control of what other cmake projects install.
    # Those cmake projects install their files in CMAKE_INSTALL_PREFIX.
    # To control what goes into the rock, the CMAKE_INSTALL_PREFIX is changed to a throwaway directory
    # and we use LUA_INSTALL_PREFIX, LUA_INSTALL_LIBDIR and LUA_INSTALL_LUADIR variables as install ``DESTINATION`` directories
    set(CMAKE_INSTALL_PREFIX "${CMAKE_BINARY_DIR}/unused-install" CACHE PATH
        "Throwaway install prefix path to avoid shipping unecessary files when packaging the rock file" FORCE)

    # Tell other cmake projects to not choose their own default CMAKE_INSTALL_PREFIX
    set(CMAKE_INSTALL_PREFIX_INITIALIZED_TO_DEFAULT OFF)

    # Luarocks passes Windows paths with backslashes which will not be recognized as valid caracters when used in install(CODE)
    # More over, CMP0177 policy ``NEW`` behavior will normalize all ``DESTINATION`` keyword of the install() command
    # To avoid invalid character errors in install(CODE) and be consistent with CMP0177 policy ``NEW`` behavior,
    # convert into a CMake-style path with forward-slashes (/) and normalize the path after then conversion.
    cmake_path(SET LUA_INSTALL_PREFIX NORMALIZE "${LUA_INSTALL_PREFIX}")
    cmake_path(SET LUA_INSTALL_LIBDIR NORMALIZE "${LUA_INSTALL_LIBDIR}")
    cmake_path(SET LUA_INSTALL_LUADIR NORMALIZE "${LUA_INSTALL_LUADIR}")
endif()

set(DEFAULT_BUILD_TYPE "Release")

if((NOT DEFINED CMAKE_BUILD_TYPE) OR ("${CMAKE_BUILD_TYPE} " STREQUAL " "))
    message(STATUS "Setting build type to '${DEFAULT_BUILD_TYPE}' as none was specified.")
    set(CMAKE_BUILD_TYPE "${DEFAULT_BUILD_TYPE}" CACHE STRING "Choose the type of build." FORCE)
endif()

# Set the possible values of build type for cmake-gui
set(CMAKE_CONFIGURATION_TYPES "Debug;Release;MinSizeRel;RelWithDebInfo" CACHE STRING "Configs" FORCE)
set_property(CACHE CMAKE_BUILD_TYPE PROPERTY STRINGS "${CMAKE_CONFIGURATION_TYPES}")

option(BUILD_SHARED_LIBS "Build shared libraries (.dll/.so) instead of static ones (.lib/.a)" ON)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

if(MSVC AND NOT (CMAKE_GENERATOR STREQUAL "Ninja"))
    add_compile_options(/MP)
endif()

if(POLICY CMP0091)
    cmake_policy(SET CMP0091 NEW) # CMake 3.15+: leave MSVC runtime selection out of default CMAKE_<LANG>_FLAGS_<CONFIG> flags
endif()

include(cmake/list_commands.cmake)

# ===============
# Lua
# ===============
include(cmake/FindLua.cmake)

# ===============
# Luarocks
# ===============
add_subdirectory(luarocks)

set(LUA_ONLY "$ENV{LUA_ONLY}")
if (LUA_ONLY)
    message(STATUS "Processing Lua related targets only")
    unset(LUA_INCLUDE_DIR CACHE)
    unset(LUA_INTERPRETER CACHE)
    unset(LUA_LIBRARY CACHE)
    return()
endif()

# ===============
# Python
# ===============
include(cmake/UsePython3Venv.cmake)
if (UNIX)
    pip_install(build auditwheel)
elseif(WIN32)
    pip_install(build delvewheel)
endif()

# Needed python packages
pip_install(numpy)

# ===============
# Node
# ===============
find_program(NODE_EXECUTABLE NAMES node REQUIRED)

if (WIN32)
    find_program(NPM_EXECUTABLE NAMES npm.cmd REQUIRED)
else()
    find_program(NPM_EXECUTABLE NAMES npm REQUIRED)
endif()

if(NOT EXISTS "${CMAKE_SOURCE_DIR}/node_modules")
    execute_process(
        COMMAND "${NPM_EXECUTABLE}" ci
        WORKING_DIRECTORY "${CMAKE_SOURCE_DIR}"
        COMMAND_ECHO STDERR
        COMMAND_ERROR_IS_FATAL ANY
    )
endif()

# ===============
# OpenCV
# ===============
include(opencv/OpenCVConfig.cmake)
string(REPLACE "." "" OpenCV_DLLVERSION ${OpenCV_VERSION})
string(REPLACE "." ";" OpenCV_VERSION_PARTS ${OpenCV_VERSION})

# ===============
# OpenCV Lua
# ===============
add_subdirectory(opencv_lua "opencv_lua${LUA_MULTI_CONFIG_SUFFIX}")
