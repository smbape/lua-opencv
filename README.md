# OpenCV bindings for lua

OpenCV bindings for luajit and lua 5.1/5.2/5.3/5.4/5.5.

The aim is to make it as easy to use as [opencv-python](https://pypi.org/project/opencv-python/).

Therefore the [OpenCV documentation](https://docs.opencv.org/4.x/index.html) should be the reference.

## Table Of Contents

<!-- START doctoc generated TOC please keep comment here to allow auto update -->
<!-- DON'T EDIT THIS SECTION, INSTEAD RE-RUN doctoc TO UPDATE -->

- [Installation](#installation)
  - [Prerequisites to source rock install](#prerequisites-to-source-rock-install)
    - [Windows](#windows)
    - [Linux](#linux)
      - [Debian, Ubuntu](#debian-ubuntu)
      - [Fedora](#fedora)
      - [Almalinux 8](#almalinux-8)
      - [Almalinux 9, 10](#almalinux-9-10)
  - [How to install](#how-to-install)
- [Examples](#examples)
  - [Show an image](#show-an-image)
  - [Video capture Camera](#video-capture-camera)
  - [Rotate an image](#rotate-an-image)
  - [Drawing contours](#drawing-contours)
  - [Template matching](#template-matching)
- [Running examples](#running-examples)
  - [Prerequisites to run examples](#prerequisites-to-run-examples)
    - [Windows](#windows-1)
    - [Linux](#linux-1)
  - [Initialize the project](#initialize-the-project)
    - [Windows](#windows-2)
    - [Linux](#linux-2)
- [Usage with LÖVE](#usage-with-l%C3%96ve)
  - [Prerequisites](#prerequisites)
    - [Windows](#windows-3)
    - [Linux](#linux-3)
  - [Example](#example)
- [Hosting you own binary rocks](#hosting-you-own-binary-rocks)
- [Keyword arguments](#keyword-arguments)
- [How to translate python/c++ code](#how-to-translate-pythonc-code)
  - [Python translation example](#python-translation-example)
- [Lua Gotchas](#lua-gotchas)
  - [1-indexed](#1-indexed)
  - [Instance method calls](#instance-method-calls)
  - [Strict compliance with the documentation](#strict-compliance-with-the-documentation)
  - [Memory](#memory)
  - [Matrix manipulation](#matrix-manipulation)
    - [LuaJIT with jit enabled](#luajit-with-jit-enabled)
      - [As a multi dimensional matrix](#as-a-multi-dimensional-matrix)
      - [As a 1D matrix](#as-a-1d-matrix)
- [Breaking changes from 4.12.0-1](#breaking-changes-from-4120-1)
- [Switching from [sol2] to plain-c](#switching-from-sol2-to-plain-c)

<!-- END doctoc generated TOC please keep comment here to allow auto update -->

## Installation

Prebuilt binaries are available for [LuaJIT 2.1](https://luajit.org/) and [Lua 5.1/5.2/5.3/5.4/5.5](https://www.lua.org/versions.html), and only on Windows and Linux.

### Prerequisites to source rock install

#### Windows

  - Install [Git](https://git-scm.com/)
  - Install [LuaRocks](https://github.com/luarocks/luarocks/wiki/Installation-instructions-for-Windows)
  - Install [NodeJS](https://nodejs.org/en/download/current)
  - Install [Python 3.9...<3.15](https://www.python.org/downloads/)
  - Install [Visual Studio 2026 with .NET Desktop and C++ Desktop](https://visualstudio.microsoft.com/fr/downloads/)
  - In your windows search, search and open the `x64 Native Tools Command Prompt for VS`
  - Specify [Ninja](https://ninja-build.org/) as the default CMake generator `set CMAKE_GENERATOR=Ninja`

#### Linux

  - Install [CMake >= 3.25](https://cmake.org/download/)
  - Install [LuaRocks](https://github.com/luarocks/luarocks/wiki/Installation-instructions-for-Unix)
  - Install [Ninja](https://ninja-build.org/)
  - Install [NodeJS](https://nodejs.org/en/download/current)
  - Install needed packages (see below for you corresponding distribution).
  - Specify [Ninja](https://ninja-build.org/) as the default CMake generator `export CMAKE_GENERATOR=Ninja`

##### Debian, Ubuntu

```sh
sudo apt install -y build-essential curl git libavcodec-dev libavformat-dev libdc1394-dev \
    liblapacke-dev libjpeg-dev libopenblas-dev libpng-dev libreadline-dev libswscale-dev libtbb-dev \
    patchelf pkg-config python3-pip python3-venv qtbase5-dev unzip wget zip
sudo apt install -y libtbbmalloc2 || apt install -y libtbb2
```

##### Fedora

```sh
sudo dnf install -y curl dejavu-sans-fonts gcc gcc-c++ git \
    lapack-devel libjpeg-devel libpng-devel make openblas-devel patch patchelf pkg-config \
    python3-pip qt5-qtbase-devel readline-devel tbb-devel unzip wget zip \
    libavcodec-free-devel libavformat-free-devel libdc1394-devel libswscale-free-devel
```

##### Almalinux 8

```sh
sudo dnf install -y curl dejavu-sans-fonts git \
    libjpeg-devel libpng-devel make patch pkg-config \
    qt5-qtbase-devel readline-devel tbb-devel unzip wget zip \
    openssl-devel && \
sudo config-manager --set-enabled powertools && \
sudo dnf install -y almalinux-release-devel epel-release && \
sudo dnf install -y https://mirrors.rpmfusion.org/free/el/rpmfusion-free-release-8.noarch.rpm
sudo dnf install -y https://mirrors.rpmfusion.org/nonfree/el/rpmfusion-nonfree-release-8.noarch.rpm && \
sudo dnf update -y && \
sudo dnf install -y ffmpeg-devel gcc-toolset-14-gcc gcc-toolset-14-gcc-c++ lapack-devel libdc1394-devel openblas-devel patchelf python3.12-pip && \
source /opt/rh/gcc-toolset-14/enable
```

##### Almalinux 9, 10

```sh
sudo dnf install -y curl dejavu-sans-fonts gcc gcc-c++ git \
    libjpeg-devel libpng-devel make patch pkg-config \
    python3-pip qt5-qtbase-devel readline-devel tbb-devel unzip wget zip \
    openssl-devel && \
sudo config-manager --set-enabled crb && \
sudo dnf install -y almalinux-release-devel epel-release && \
sudo dnf install -y https://mirrors.rpmfusion.org/free/el/rpmfusion-free-release-9.noarch.rpm
sudo dnf install -y https://mirrors.rpmfusion.org/nonfree/el/rpmfusion-nonfree-release-9.noarch.rpm && \
sudo dnf update -y && \
sudo dnf install -y lapack-devel libavcodec-free-devel libavformat-free-devel libdc1394-devel libswscale-free-devel openblas-devel patchelf
```

### How to install

I recommend you to try to install the prebuilt binary.

```sh
luarocks install --server=https://github.com/smbape/luarocks-binaries/releases/download/v0.0.1 opencv_lua
```

Or to specify the target lua version with one of the following commands

```sh
luarocks install --server=https://github.com/smbape/luarocks-binaries/releases/download/v0.0.1 opencv_lua 5.0.0luajit2.1
luarocks install --server=https://github.com/smbape/luarocks-binaries/releases/download/v0.0.1 opencv_lua 5.0.0lua5.5
luarocks install --server=https://github.com/smbape/luarocks-binaries/releases/download/v0.0.1 opencv_lua 5.0.0lua5.4
luarocks install --server=https://github.com/smbape/luarocks-binaries/releases/download/v0.0.1 opencv_lua 5.0.0lua5.3
luarocks install --server=https://github.com/smbape/luarocks-binaries/releases/download/v0.0.1 opencv_lua 5.0.0lua5.2
luarocks install --server=https://github.com/smbape/luarocks-binaries/releases/download/v0.0.1 opencv_lua 5.0.0lua5.1
```

Those prebuilt binaries should work on Windows and many linux distributions and have been tested on:
  - Windows 11
  - Ubuntu 22.04
  - Ubuntu 24.04 
  - Ubuntu 26.04
  - Debian 12
  - Debian 13
  - Fedora 43
  - Fedora 44
  - Fedora 45
  - Almalinux 8
  - Almalinux 9
  - Almalinux 10

If none of the above works for you, then install the source rock with

```sh
luarocks install --server=https://github.com/smbape/luarocks-binaries/releases/download/v0.0.1 opencv_lua 5.0.0
```

## Examples

More examples can be found in the [samples](samples) directory.

### Show an image

```lua
local opencv_lua = require("opencv_lua")
local cv = opencv_lua.cv

local img = cv.imread("lena.jpg")
cv.imshow("Image", img)
cv.waitKey()
cv.destroyAllWindows()
```

### Video capture Camera

```lua
local opencv_lua = require("opencv_lua")
local cv = opencv_lua.cv
local int = opencv_lua.math.int

local camId = 0
local cap = cv.VideoCapture(camId)
if not cap:isOpened() then error("!>Error: cannot open the camera " .. camId) end

local CAP_FPS = 60
local CAP_SPF = int(1000 / CAP_FPS)

cap:set(cv.CAP_PROP_FRAME_WIDTH, 1280)
cap:set(cv.CAP_PROP_FRAME_HEIGHT, 720)
cap:set(cv.CAP_PROP_FPS, CAP_FPS)

while true do
    -- Without this, memory grows indefinitely
    collectgarbage()

    local start = cv.getTickCount()
    local read, frame = cap:read()
    if not read then
        io.stderr:write("!>Error: cannot read the camera.\n")
    end
    local fps = cv.getTickFrequency() / (cv.getTickCount() - start)

    -- Flip the image horizontally to give the mirror impression
    local frame = cv.flip(frame, 1)

    cv.putText(frame, string.format("FPS : %.2f", fps), { 10, 30 }, cv.FONT_HERSHEY_PLAIN, 2, {255, 0, 255}, 3)
    cv.imshow("capture camera", frame)

    local key = cv.waitKey(CAP_SPF)
    if key == 0x1b or key == string.byte("q") or key == string.byte("Q") then break end
end

cv.destroyAllWindows()
```

### Rotate an image

```lua
local opencv_lua = require("opencv_lua")
local cv = opencv_lua.cv

local img = cv.imread("lena.jpg")
local angle = 20
local scale = 1

local size = { img.width, img.height }
local center = { img.width / 2, img.height / 2 }
local M = cv.getRotationMatrix2D(center, -angle, scale)
local rotated = cv.warpAffine(img, M, size)

cv.imshow("Rotation", rotated)
cv.waitKey()
cv.destroyAllWindows()
```

### Drawing contours

```lua
local opencv_lua = require("opencv_lua")
local cv = opencv_lua.cv

local img = cv.imread("pic1.png")
local img_grey = cv.cvtColor(img, cv.COLOR_BGR2GRAY)
local ret, thresh = cv.threshold(img_grey, 100, 255, cv.THRESH_BINARY)
local contours, hierarchy = cv.findContours(thresh, cv.RETR_TREE, cv.CHAIN_APPROX_SIMPLE)

print("Found " .. #contours .. " contours")

cv.drawContours(img, contours, -1, { 0, 0, 255 }, 2)

cv.imshow("Image", img)
cv.waitKey()
cv.destroyAllWindows()
```

### Template matching

```lua
local opencv_lua = require("opencv_lua")
local cv = opencv_lua.cv

--[[
Sources:
    https://docs.opencv.org/4.x/d4/dc6/tutorial_py_template_matching.html
--]]

local img_rgb = cv.imread("mario.png")
assert(not img_rgb:empty(), "file could not be read, check with os.path.exists()")
local img_gray = cv.cvtColor(img_rgb, cv.COLOR_BGR2GRAY)
local template = cv.imread("mario_coin.png", cv.IMREAD_GRAYSCALE)
assert(not template:empty(), "file could not be read, check with os.path.exists()")

local h, w = template.height, template.width

local res = cv.matchTemplate(img_gray, template, cv.TM_CCOEFF_NORMED)
local threshold = 0.8

-- transform into an lua table for faster processing in lua
local rows, cols = res.rows, res.cols
res = res:table()

for j = 1, rows do
    local y = j - 1
    for i = 1, cols do
        local x = i - 1
        if res[j][i] >= threshold then
            cv.rectangle(img_rgb, { x, y }, { x + w, y + h }, { 0, 0, 255 }, 2)
        end
    end
end

cv.imshow("res.png", img_rgb)
cv.waitKey()
cv.destroyAllWindows()
```

## Running examples

All the examples in the samples directory can be run by following theses instructions.

### Prerequisites to run examples

#### Windows

  - Install [Git](https://git-scm.com/)
  - Install [NodeJS](https://nodejs.org/en/download/current)
  - Install [Visual Studio 2026 with '.NET desktop development' and 'Desktop development with C++'](https://visualstudio.microsoft.com/fr/downloads/)
  - In your windows search, search and open the `x64 Native Tools Command Prompt for VS`

#### Linux

  - Install [NodeJS](https://nodejs.org/en/download/current)
  - Install [CMake >= 3.25](https://cmake.org/download/)
  - Install [Ninja](https://ninja-build.org/)
  - Install needed packages:
    - Debian, Ubuntu: `sudo apt install -y curl g++ gcc git libgl1 libglib2.0-0 libreadline-dev libsm6 libxext6 make python3-pip python3-venv unzip wget`
    - Fedora, Almalinux 9, Almalinux 10: `sudo dnf install -y curl gcc gcc-c++ git glib2 readline-devel libglvnd-glx libSM libXext make patch python3-pip unzip wget`
    - Almalinux 8: `sudo dnf install -y curl gcc gcc-c++ git glib2 readline-devel libglvnd-glx libSM libXext make patch python3.12-pip unzip wget`

### Initialize the project

#### Windows

```cmd
git clone --depth 1 --branch 5.0.0 https://github.com/opencv/opencv.git
git clone --depth 1 --branch 5.0.0 https://github.com/opencv/opencv_contrib.git
git clone --depth 1 --branch v5.0.0-1 https://github.com/smbape/lua-opencv.git
cd lua-opencv
@REM build.bat "-DLua_VERSION=luajit-2.1" --target luajit --install
@REM available versions are 5.1, 5.2, 5.3, 5.4, 5.5
build.bat "-DLua_VERSION=5.5" --target lua --install
build.bat "-DLua_VERSION=5.5" --target luarocks
@REM luarocks\luarocks.bat install --server=https://github.com/smbape/luarocks-binaries/releases/download/v0.0.1 opencv_lua 5.0.0luajit2.1
luarocks\luarocks.bat install --server=https://github.com/smbape/luarocks-binaries/releases/download/v0.0.1 opencv_lua
luarocks\luarocks.bat install --deps-only samples\samples-scm-1.rockspec
npm ci
node scripts\test.js --Release "!AKAZE_match.lua" "!digits.lua" "!introduction_to_svm.lua" "!non_linear_svms.lua" "!objectDetection.lua"
@REM node scripts\test.js --Release -- object_detection.lua -- ssd_tf --input vtest.avi
```

#### Linux

```sh
git clone --depth 1 --branch 5.0.0 https://github.com/opencv/opencv.git
git clone --depth 1 --branch 5.0.0 https://github.com/opencv/opencv_contrib.git
git clone --depth 1 --branch v5.0.0-1 https://github.com/smbape/lua-opencv.git
cd lua-opencv
# ./build.sh "-DLua_VERSION=luajit-2.1" --target luajit --install
# available versions are 5.1, 5.2, 5.3, 5.4, 5.5
./build.sh "-DLua_VERSION=5.5" --target lua --install
./build.sh "-DLua_VERSION=5.5" --target luarocks
# ./luarocks/luarocks install --server=https://github.com/smbape/luarocks-binaries/releases/download/v0.0.1 opencv_lua 5.0.0luajit2.1
./luarocks/luarocks install --server=https://github.com/smbape/luarocks-binaries/releases/download/v0.0.1 opencv_lua
./luarocks/luarocks install --deps-only samples/samples-scm-1.rockspec
npm ci
node scripts/test.js --Release "!AKAZE_match.lua" "!digits.lua" "!introduction_to_svm.lua" "!non_linear_svms.lua" "!objectDetection.lua"
# node scripts/test.js --Release -- object_detection.lua -- ssd_tf --input vtest.avi
```

## Usage with LÖVE

### Prerequisites

  - Install [LÖVE - Free 2D Game Engine](https://love2d.org/)

#### Windows

With Git Bash, download and extract the library with the following commands

```sh
curl -L https://github.com/smbape/luarocks-binaries/releases/download/v0.0.1/opencv_lua-5.0.0luajit2.1-1.win32-x86_64.rock -o opencv_lua-5.0.0luajit2.1-1.win32-x86_64.rock
mkdir -p third_party
/c/Windows/System32/tar.exe -xf opencv_lua-5.0.0luajit2.1-1.win32-x86_64.rock -C third_party lib
```

#### Linux

Download and extract the library with the following commands

```sh
curl -L https://github.com/smbape/luarocks-binaries/releases/download/v0.0.1/opencv_lua-5.0.0luajit2.1-1.linux-x86_64.rock -o opencv_lua-5.0.0luajit2.1-1.linux-x86_64.rock
unzip -d third_party -o opencv_lua-5.0.0luajit2.1-1.linux-x86_64.rock 'lib/**'
```

### Example

```lua
-- add lib directory to the search path of shared libraries modules
local ext = jit.os == "Windows" and ".dll" or jit.os == "Linux" and ".so" or jit.os == "OSX" and ".dylib"
local sep = package.config:sub(1, 1)
package.cpath = arg[1] .. sep .. "third_party" .. sep .. "lib" .. sep .. "?" .. ext .. ";" .. package.cpath

local opencv_lua = require("opencv_lua")
local cv = opencv_lua.cv

local function newMatView(imageData)
    -- Conversion between OpenCV array type and LÖVE PixelFormat
    -- see https://love2d.org/wiki/PixelFormat
    local PIXEL_FORMAT_TO_OPENCV_ARRAY_TYPE = {
        r8 = cv.CV_8UC1,
        rg8 = cv.CV_8UC2,
        rgba8 = cv.CV_8UC4,
        srgba8 = cv.CV_8UC4,
        r16 = cv.CV_16UC1,
        rg16 = cv.CV_16UC2,
        rgba16 = cv.CV_16UC4,
        r16f = cv.CV_16FC1,
        rg16f = cv.CV_16FC2,
        rgba16f = cv.CV_16FC4,
        r32f = cv.CV_32FC1,
        rg32f = cv.CV_32FC2,
        rgba32f = cv.CV_32FC4,
    }

    local arrayType = PIXEL_FORMAT_TO_OPENCV_ARRAY_TYPE[imageData:getFormat()]
    if arrayType == nil then
        error(string.format("Unsupported PixelFormat %s", imageData:getFormat()))
    end

    -- Matrix constructors that take data and step parameters do not allocate matrix data.
    -- Instead, they just initialize the matrix header that points to the specified data, which means that no data is copied.
    -- This operation is very efficient and can be used to process external data using OpenCV functions.
    -- see https://docs.opencv.org/4.x/d3/d63/classcv_1_1Mat.html#a9fa74fb14362d87cb183453d2441948f
    return cv.Mat(opencv_lua.kwargs({
        ["size"] = { imageData:getWidth(), imageData:getHeight() },
        ["type"] = arrayType,
        ["data"] = imageData:getPointer(),
    }))
end

local function newImageDataFromMat(mat)
    -- Conversion between LÖVE PixelFormat and OpenCV array type
    -- see https://love2d.org/wiki/PixelFormat
    local OPENCV_ARRAY_TYPE_TO_PIXEL_FORMAT = {
        [cv.CV_8UC1] = "r8",
        [cv.CV_8UC2] = "rg8",
        [cv.CV_8UC4] = "rgba8",
        [cv.CV_16UC1] = "r16",
        [cv.CV_16UC2] = "rg16",
        [cv.CV_16UC4] = "rgba16",
        [cv.CV_16FC1] = "r16f",
        [cv.CV_16FC2] = "rg16f",
        [cv.CV_16FC4] = "rgba16f",
        [cv.CV_32FC1] = "r32f",
        [cv.CV_32FC2] = "rg32f",
        [cv.CV_32FC4] = "rgba32f",
    }

    local format = OPENCV_ARRAY_TYPE_TO_PIXEL_FORMAT[mat:type()]
    if format == nil then
        error(string.format("Unable get PixelFormat from cv::Mat array type from %i", mat:type()))
    end

    local imageData = love.image.newImageData(mat.width, mat.height, format)
    mat:copyTo(newMatView(imageData))

    return imageData
end

local image

function love.load()
    -- OpenCV uses BGR color space
    -- LÖVE uses RGBA color space
    -- local mat = cv.imread("opencv_data/pic1.png")
    -- local imageData = newImageDataFromMat(cv.cvtColor(mat, cv.COLOR_BGR2RGBA))

    -- Load a raw (decoded) image data.
    -- LÖVE uses RGBA color space by default
    local imageData = love.image.newImageData("opencv_data/pic1.png")

    local img = newMatView(imageData)

    -- Process the image with OpenCV
    local img_grey = cv.cvtColor(img, cv.COLOR_RGBA2GRAY)
    local ret, thresh = cv.threshold(img_grey, 100, 255, cv.THRESH_BINARY)
    local contours, hierarchy = cv.findContours(thresh, cv.RETR_TREE, cv.CHAIN_APPROX_SIMPLE)

    -- LÖVE uses RGBA color space
    cv.drawContours(img, contours, -1, { 255, 0, 0, 255 }, 2)

    -- Create a drawable image
    image = love.graphics.newImage(imageData)
end

function love.draw()
    love.graphics.draw(image, 10, 10)
end

```
  

## Hosting you own binary rocks

If the provided binray rocks are not suitable for your environnment, you can install the source rock.  
However, installing the source rock takes a long time (01h25mn on my old computer, 30mn on the new one).  
Therefore, it is not practical to repeat that process again.  
To avoid that long install time, you can host your own prebuilt binary rocks on a private server.

Windows: [Hosting you own binary rocks on Windows](docs/hosting-you-own-binary-rocks-Windows.md)

Linux: [Hosting you own binary rocks on Linux](docs/hosting-you-own-binary-rocks-Linux.md)

## Keyword arguments

Similar to python [keyword arguments](https://docs.python.org/3/glossary.html#term-argument) or c# [Named parameters](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/classes-and-structs/named-and-optional-arguments#named-arguments), keyword arguments free you from matching the order of arguments to the order of parameters in the parameter lists of called methods.

When a function has multiple default parameters, keyword arguments allow you to override only the needed parameters without specifying the previous default parameters.

As an example, given the documentation of [cv.normalize](https://docs.opencv.org/4.x/d2/de8/group__core__array.html#ga87eef7ee3970f86906d69a92cbf064bd)

```cpp
void cv::normalize  (   InputArray       src,
                        InputOutputArray dst,
                        double           alpha = 1,
                        double           beta = 0,
                        int              norm_type = NORM_L2,
                        int              dtype = -1,
                        InputArray       mask = noArray()
    )       
Python:
    cv.normalize( src, dst[, alpha[, beta[, norm_type[, dtype[, mask]]]]] ) -> dst
```

the following expressions are equivalent:

```lua
cv.normalize(src, dst, alpha, beta, norm_type, dtype, mask)
cv.normalize(src, dst, alpha, beta, norm_type, dtype, opencv_lua.kwargs({ mask = mask }))
cv.normalize(src, dst, alpha, beta, norm_type, opencv_lua.kwargs({ dtype = dtype, mask = mask }))
cv.normalize(src, dst, alpha, beta, opencv_lua.kwargs({ norm_type = norm_type, dtype = dtype, mask = mask }))
cv.normalize(src, dst, alpha, opencv_lua.kwargs({ beta = beta, norm_type = norm_type, dtype = dtype, mask = mask }))
cv.normalize(src, dst, opencv_lua.kwargs({ alpha = alpha, beta = beta, norm_type = norm_type, dtype = dtype, mask = mask }))
cv.normalize(src, opencv_lua.kwargs({ dst = dst, alpha = alpha, beta = beta, norm_type = norm_type, dtype = dtype, mask = mask }))
cv.normalize(opencv_lua.kwargs({ src = src, dst = dst, alpha = alpha, beta = beta, norm_type = norm_type, dtype = dtype, mask = mask }))
```

Of course, optional parameters are not mandatory. In other words, if you only want to change the `norm_type` parameter, you can do

```lua
cv.normalize(src, dst, opencv_lua.kwargs({ norm_type = cv.NORM_L1 }))
```

## How to translate python/c++ code

The transformation will usually be straight from python.

`tuples` and `arrays` become `tables`.

`numpy` calls and `arrays` manipulations have their `cv.Mat` counter parts.

`keyword arguments` will be wrapped within `opencv_lua.kwargs`.

### Python translation example

```python
import cv2 as cv

img = cv.imread(cv.samples.findFile("pic1.png"))
img_grey = cv.cvtColor(img, cv.COLOR_BGR2GRAY)
ret, thresh = cv.threshold(img_grey, 100, 255, cv.THRESH_BINARY)
contours, hierarchy = cv.findContours(thresh, cv.RETR_TREE, cv.CHAIN_APPROX_SIMPLE)

print(f"Found { len(contours) } contours")

cv.drawContours(img, contours, -1, ( 0, 0, 255 ) , 2)

cv.imshow("Image", img)
cv.waitKey()
cv.destroyAllWindows()
```

```lua
local opencv_lua = require("opencv_lua")
local cv = opencv_lua.cv

local img = cv.imread(cv.samples.findFile("pic1.png"))
local img_grey = cv.cvtColor(img, cv.COLOR_BGR2GRAY)
local ret, thresh = cv.threshold(img_grey, 100, 255, cv.THRESH_BINARY)
local contours, hierarchy = cv.findContours(thresh, cv.RETR_TREE, cv.CHAIN_APPROX_SIMPLE)

print("Found " .. #contours .. " contours")

cv.drawContours(img, contours, -1, { 0, 0, 255 }, 2)

cv.imshow("Image", img)
cv.waitKey()
cv.destroyAllWindows()
```

## Lua Gotchas

### 1-indexed

Arrays are 1-indexed in `lua`, and 0-indexed in python/c/c++. Therefore, if you see in python/c/c++ `p[0]` for arrays or tuples, you should write in lua `p[1]`

More over, opencv functions still expect 0-indexed parameters. For exemple

```lua
for i = 1, #contours do
    -- Notice the i - 1
    cv.drawContours(src, contours, i - 1, {0, 0, 255}, 2)
end
```

### Instance method calls

Instance methods are called with `:` not `.`.

If you see in python

```python
cap = cv.VideoCapture(camId)
read, frame = cap.read()
```

You should write in lua

```lua
cap = cv.VideoCapture(camId)
read, frame = cap:read()
```

### Strict compliance with the documentation

For backwards compatibility, python still allows an old syntax for enums and call constructors. This library does not.

If you see in python

```python
cv.ml.SVM_create(...)
cv.ml.SVM_C_SVC
cv.TERM_CRITERIA_MAX_ITER
```

You should write in lua

```lua
cv.ml.SVM.create(...)
cv.ml.SVM.C_SVC
cv.TermCriteria.MAX_ITER
```

### Memory

Image processing can use up a lot of memory. Relying solely on the behaviour of the garbage collector can cause your program to consume more memory than necessary.

Therefore, think about calling `collectgarbage` in those cases.

```lua
local cap = cv.VideoCapture(0)
while true do
    -- Without this, memory grows indefinitely
    collectgarbage()

    local read, frame = cap:read()
    cv.imshow("capture camera", frame)
    if cv.waitKey(0) == 0x1b then break end
end
```

### Matrix manipulation

For maximum speed performance, when you need to manipulate matrices in lua, convert them to `table`s, do your manipulation and convert them back to matrices

```lua
-- transform into an lua table for faster processing in lua
local rows, cols, type_ = res.rows, res.cols, res:type()
res = res:table()

for j = 1, rows do
    local y = j - 1
    for i = 1, cols do
        local x = i - 1
        if res[j][i] >= threshold then
            cv.rectangle(img_rgb, { x, y }, { x + w, y + h }, { 0, 0, 255 }, 2)
        end
    end
end

res = cv.Mat.createFromArray(res, type_)
```

#### LuaJIT with jit enabled

If you are using [LuaJIT](https://luajit.org/) and you matrix is isContinuous, there is a way to avoid the table conversion and get a performance boost (5x) with the usage of the [FFI Library](https://luajit.org/ext_ffi.html)

See [samples/lua/perf.lua](samples/lua/perf.lua) for the benchmark.

##### As a multi dimensional matrix

More code for initialization, but easier to manipulate.

```lua
local opencv_lua = require("opencv_lua")
local cv = opencv_lua.cv
local ffi = require("ffi")

local rows = 512
local cols = 512
local channels = 3
local mat = cv.Mat({ rows, cols, channels }, cv.CV_8U, 255.0)

local ctypes = {
    [cv.CV_8U] = "unsigned char",
    [cv.CV_8S] = "char",
    [cv.CV_16U] = "unsigned short",
    [cv.CV_16S] = "short",
    [cv.CV_32S] = "int",
    [cv.CV_32F] = "float",
    [cv.CV_64F] = "double",
}

local matrix_t = ffi.typeof("$[$][$][$]", ffi.typeof(ctypes[mat:depth()]), rows, cols, channels)
local matrix_ptr = ffi.cast(ffi.typeof("$*", matrix_t), mat.data)
local bytes = matrix_ptr[0]

local sum = 0
for i = 0, rows - 1 do
    for j = 0, cols - 1 do
        for k = 0, channels - 1 do
            sum = sum + bytes[i][j][k]
        end
    end
end
```

##### As a 1D matrix

Slighlty faster (0% to 5%), but harder to manipulate due to coordinate calculation.

```lua
local opencv_lua = require("opencv_lua")
local cv = opencv_lua.cv
local ffi = require("ffi")

local rows = 512
local cols = 512
local channels = 3
local mat = cv.Mat({ rows, cols, channels }, cv.CV_8U, 255.0)

local ctypes = {
    [cv.CV_8U] = "unsigned char",
    [cv.CV_8S] = "char",
    [cv.CV_16U] = "unsigned short",
    [cv.CV_16S] = "short",
    [cv.CV_32S] = "int",
    [cv.CV_32F] = "float",
    [cv.CV_64F] = "double",
}

local bytes = ffi.cast(ctypes[mat:depth()] .. "*", mat.data)

local sum = 0
for i = 0, rows - 1 do
    for j = 0, cols - 1 do
        for k = 0, channels - 1 do
            sum = sum + bytes[i * cols * channels + j * channels + k]
        end
    end
end
```

## Breaking changes from 4.12.0-1

Vector objects (objects created with opencv_lua.VectorOf*) are now 0-indexed.  
It was initially 1-indexed to mimic [sol2] vectors.  
However, the need of those objects, instead of tables, is usually to reflect the c/c++ code.  
In those cases, translation to lua is more straight forward.

## Switching from [sol2] to plain-c

My aim was to create a binding that was at least as fast as the python alternative.

The first implementation using [sol2] was functional but slower than python in some cases.

Those cases included class instance recognition, functions with multiple overloads (cv::Mat has 20 overloads), returning maps and vectors as userdata.

A small test with plain c/c++ bindings of those cases was much faster (5x).

The key performance points were as follows:
  - comparing the hash of the instance's metatable to determine whether it is an instance of a specific class. Inspired by [luaarray](https://www.nongnu.org/techne/lua/luaarray/)
  - checking argument type directly in stack without the sol::variadic_args intermediary
  - returning map/vector as plain tables, which are handled more quickly in lua

In addition, some side effects were a smaller binary (30% less) and a faster compilation time (an average gain of 5mn for 30mn).

I may have used [sol2] in an inefficient way. Nevertheless, I now have a more efficient implementation using plain c/c++.

It is possible to outperform python, however, I haven't found a way that comes close to python's sweet syntaxic sugars.

![benchmark.png](benchmark/benchmark.png)

[sol2]: https://github.com/ThePhD/sol2
