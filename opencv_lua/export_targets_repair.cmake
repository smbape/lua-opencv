cmake_minimum_required(VERSION 3.25)

# Purposes:
#   - preserve the ${_IMPORT_PREFIX} behaviour even when the ``DESTINATION`` keyword of an ``install()`` command is an absolute path
#   - make all our referenced paths relative to ${_IMPORT_PREFIX}/${LIBRAY_DESTINATION}/
# 
# Why:
# 
# Install prefix path must be then end user install prefix path, not our building machine prefix path.
# When using ``install()`` command with a ``DESTINATION`` keyword that is a relative path,
# cmake generated configuration files reference the end user intall prefix path as ${_IMPORT_PREFIX}.
# When using ``install()`` command with a ``DESTINATION`` keyword that is an absolute path,
# cmake hard code that absolute path in the generated configuration files.
# We want preserve the ${_IMPORT_PREFIX} behaviour even when the ``DESTINATION`` keyword of an ``install()`` command is an absolute path
# 
# When installing the rock with luarocks, ``LIBRAY_DESTINATION`` will change depending on the lua version
# Therefore, references to ${_IMPORT_PREFIX}/${LIBRAY_DESTINATION}/ will not be valid.
# One way to preserve valid references to ${_IMPORT_PREFIX}/${LIBRAY_DESTINATION}/ is
# to make all our referenced paths relative to ${_IMPORT_PREFIX}/${LIBRAY_DESTINATION}/

function(export_targets_repair_config_file_import_prefix_path _cmake_config_file)
    file(READ "${_cmake_config_file}" old_contents)

    set(new_contents "${old_contents}")

    # If the throwaway install prefix if referenced, replace it with luarocks install prefix
    string(REPLACE "${CMAKE_INSTALL_PREFIX}" "${LUA_INSTALL_PREFIX}" new_contents "${new_contents}")

    # Preserve the ${_IMPORT_PREFIX} behaviour even when the ``DESTINATION`` keyword of an ``install()`` command is an absolute path
    string(REPLACE "${LUA_INSTALL_PREFIX}" "\${_IMPORT_PREFIX}" new_contents "${new_contents}")
    string(REGEX REPLACE "set\\(_IMPORT_PREFIX [^\n)]+\\)" "${_IMPORT_PREFIX}\nstring(REGEX REPLACE \"/$\" \"\" _IMPORT_PREFIX \"\${_IMPORT_PREFIX}\")" new_contents "${new_contents}")

    # When the ``DESTINATION`` keyword of an ``install()`` command is a relative path
    # cmake generated config files compute _IMPORT_PREFIX from get_filename_component(_IMPORT_PREFIX "${CMAKE_CURRENT_LIST_FILE}" PATH)
    # and others get_filename_component(_IMPORT_PREFIX)
    # 
    # replace get_filename_component(_IMPORT_PREFIX "${CMAKE_CURRENT_LIST_FILE}" PATH)
    # with    cmake_path(SET _IMPORT_PREFIX NORMALIZE "${CMAKE_CURRENT_LIST_DIR}/${_IMPORT_PREFIX}")
    # remove all get_filename_component(_IMPORT_PREFIX lines
    set(match "get_filename_component(_IMPORT_PREFIX \"\${CMAKE_CURRENT_LIST_FILE}\" PATH)")
    set(replace "${_IMPORT_PREFIX}")
    string(REPLACE "${match}" "${replace}" new_contents "${new_contents}")
    string(REGEX REPLACE "get_filename_component\\(_IMPORT_PREFIX [^\n]+\n" "" new_contents "${new_contents}")

    # replace ${_IMPORT_PREFIX}/${LIBRAY_DESTINATION}/ with ${_IMPORT_PREFIX}/
    string(REPLACE "\${_IMPORT_PREFIX}/${LIBRAY_DESTINATION}/" "\${_IMPORT_PREFIX}/" new_contents "${new_contents}")

    if (NOT new_contents STREQUAL old_contents)
        file(WRITE "${_cmake_config_file}" "${new_contents}")
    endif()
endfunction()

function(export_targets_repair)
    cmake_path(ABSOLUTE_PATH LIBRAY_DESTINATION BASE_DIRECTORY "${CMAKE_INSTALL_PREFIX}" NORMALIZE OUTPUT_VARIABLE LIBRAY_DESTINATION)
    cmake_path(ABSOLUTE_PATH CMAKE_CONFIG_INSTALL_PATH BASE_DIRECTORY "${CMAKE_INSTALL_PREFIX}" NORMALIZE OUTPUT_VARIABLE CMAKE_CONFIG_INSTALL_PATH)

    # _IMPORT_PREFIX is the relative path from CMAKE_CONFIG_INSTALL_PATH to LIBRAY_DESTINATION
    cmake_path(RELATIVE_PATH LIBRAY_DESTINATION BASE_DIRECTORY "${CMAKE_CONFIG_INSTALL_PATH}" OUTPUT_VARIABLE _IMPORT_PREFIX)
    if(_IMPORT_PREFIX STREQUAL "/")
      set(_IMPORT_PREFIX "")
    endif()
    set(_IMPORT_PREFIX "cmake_path(SET _IMPORT_PREFIX NORMALIZE \"\${CMAKE_CURRENT_LIST_DIR}/${_IMPORT_PREFIX}\")")

    # Make LIBRAY_DESTINATION relative to LUA_INSTALL_PREFIX to track referecence of ${_IMPORT_PREFIX}/${LIBRAY_DESTINATION}/
    cmake_path(RELATIVE_PATH LIBRAY_DESTINATION BASE_DIRECTORY "${LUA_INSTALL_PREFIX}" OUTPUT_VARIABLE LIBRAY_DESTINATION)

    file(GLOB _cmake_config_files "${CMAKE_CONFIG_INSTALL_PATH}/*.cmake")
    foreach(_cmake_config_file IN LISTS _cmake_config_files)
      export_targets_repair_config_file_import_prefix_path("${_cmake_config_file}")
    endforeach()
endfunction()

export_targets_repair()
