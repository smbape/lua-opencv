const sysPath = require("node:path");
const FileUtils = require("../generator/FileUtils");

const primitiveTypes = new Set([
    "bool",
    "double",
    "cv::Scalar",
]);

const nonArrayTypes = new Set([
    "cv::Mat",
    "cv::UMat",
    "double",
    "bool",
    "cv::cuda::GpuMat",
    "cv::cuda::HostMem",
    "cv::Scalar",
]);

const ndArraySupport = new Set([
    "cv::Mat",
]);

const limitedSupport = new Map([
    ["bool", ["InputArray"]],
    ["double", ["InputArray"]],
    ["cv::Scalar", ["InputArray"]],

    // Remove OutputArray : https://github.com/opencv/opencv/blob/4.11.0/modules/core/include/opencv2/core/mat.hpp#L325
    // Remove InputOutputArray : https://github.com/opencv/opencv/blob/4.11.0/modules/core/include/opencv2/core/mat.hpp#L399
    ["std::vector<bool>", ["InputArray"]],

    // Remove InputArray : https://github.com/opencv/opencv/blob/4.11.0/modules/core/include/opencv2/core/mat.hpp#L200
    // Remove OutputArray : https://github.com/opencv/opencv/blob/4.11.0/modules/core/include/opencv2/core/mat.hpp#L327
    ["std::vector<std::vector<bool>>", ["InputOutputArray"]],
]);

const constexprRestirction = (type, restriction = null) => {
    const restrictions = [];

    if (nonArrayTypes.has(type) && !ndArraySupport.has(type)) {
        restrictions.push("!is_arrays_type");
    }

    if (limitedSupport.has(type)) {
        const validArrayTypes = limitedSupport.get(type);
        const disjuctions = validArrayTypes.map(ArrayType => `std::is_same_v<Array, cv::_${ ArrayType }>`);
        restrictions.push(disjuctions.length > 1 ? `(${ disjuctions.join(" || ") })` : disjuctions[0]);
    }

    if (restrictions.length === 1 && restrictions[0].startsWith("(") && restrictions[0].endsWith(")")) {
        restrictions[0] = restrictions[0].slice(1, -1);
    }

    if (restriction) {
        restrictions.push(restriction);
    }

    if (restrictions.length === 0) {
        return "";
    }

    return restrictions.join(" && ");
};

const constexprWrap = (type, spaces, expr, alternative = false) => {
    const restriction = constexprRestirction(type);

    if (restriction.length === 0) {
        return expr;
    }

    const indent = " ".repeat(spaces);
    const lines = expr.replace(new RegExp(`^${ indent }`, "mg"), "").split("\n");

    expr = `
        if constexpr (${ restriction }) {
            ${ lines.join(`\n${ " ".repeat(12) }`) }
        }
    `.trim().replace(/^ {8}/mg, indent);

    if (alternative) {
        expr += " ";
        expr += `
            else {
                ${ alternative.replace(new RegExp(`^${ indent }`, "mg"), "").split("\n").join(`\n${ " ".repeat(16) }`) }
            }
        `.trim().replace(/^ {12}/mg, indent);
    }

    return expr;
};

const knownArrayTypes = [
    // Unique types
    "cv::Mat",
    "cv::UMat",
    "bool",
    "cv::RotatedRect",
    "cv::Range",
    "cv::Moments",

    // Ambiguous because number
    "uchar",
    "schar",
    "char",
    "ushort",
    "short",
    "int",
    "float",
    "double",
    // "float16_t",

    // Ambiguous because array of numbers
    "cv::Point3i",
    "cv::Point3f",
    "cv::Point3d",

    // "cv::Point2l", // DataType<int64>::depth is not defined
    "cv::Point2f",
    "cv::Point2d",
    "cv::Point",

    "cv::Rect2f",
    "cv::Rect2d",
    "cv::Rect",

    // "cv::Size2l", // DataType<int64>::depth is not defined
    "cv::Size2f",
    "cv::Size2d",
    "cv::Size",
];

// Ambiguous because array of numbers
for (const _Tp of ["b", "s", "w"]) {
    for (const cn of [2, 3, 4]) { // eslint-disable-line no-magic-numbers
        knownArrayTypes.push(`cv::Vec${ cn }${ _Tp }`);
    }
}

for (const cn of [2, 3, 4, 6, 8]) { // eslint-disable-line no-magic-numbers
    knownArrayTypes.push(`cv::Vec${ cn }i`);
}

for (const _Tp of ["f", "d"]) {
    for (const cn of [2, 3, 4, 6]) { // eslint-disable-line no-magic-numbers
        knownArrayTypes.push(`cv::Vec${ cn }${ _Tp }`);
    }
}

const length = knownArrayTypes.length;

// Mat and UMat does not have vector<vector>
for (let i = 2; i < length; i++) {
    knownArrayTypes.push(`std::vector<${ knownArrayTypes[i] }>`);
}

for (let i = 0; i < knownArrayTypes.length; i++) {
    knownArrayTypes[i] = `std::vector<${ knownArrayTypes[i] }>`;
}

const types = [...nonArrayTypes, ...knownArrayTypes];

const hdr = `
    #pragma once

    namespace LUA_MODULE_NAME {
        template<typename Array, bool is_arrays_type>
        struct _OptionalArray;

        // InputArray, OutputArray, InputOutputArray
        template<typename Array>
        using OptionalArray = _OptionalArray<Array, false>;

        // InputArrayOfArrays, OutputArrayOfArrays, InputOutputArrayOfArrays
        template<typename Array>
        using OptionalArrays = _OptionalArray<Array, true>;

        template<typename Array, bool is_arrays_type>
        void lua_push(lua_State* L, const _OptionalArray<Array, is_arrays_type>& opt_array);

        template<typename Array>
        inline auto lua_toarray(lua_State* L, int index, Array*, bool& is_valid) {
            // COPY or MOVE constructor/assignment
            return OptionalArray<Array>(L, index, is_valid);
        }

        template<typename Array>
        inline auto lua_toarrays(lua_State* L, int index, Array*, bool& is_valid, const bool nd_mat = false) {
            // COPY or MOVE constructor/assignment
            return OptionalArrays<Array>(L, index, is_valid, nd_mat);
        }

        void register_OptionArray(lua_State* L);
    }
`.replace(/^ {4}/mg, "").trim().replace(/[^\S\n]+$/mg, "").replaceAll(" ".repeat(4), "\t");

const luaTypes = new RegExp(`^(?:${ [
    "bool",
    "uchar",
    "schar",
    "char",
    "ushort",
    "short",
    "int",
    "float",
    "double",
    // "float16_t",

    "cv::(?:Point|Rect|Scalar|Size|Vec)(?:\\d[bdfisw])?",
].join("|") })$`);

const hdr_impl = `
    #pragma once

    #include <lua_bridge_common.hdr.hpp>
    #include <opencv2/opencv.hpp>

    /**
     * Internal class used to create
     *   InputArray, OutputArray, InputOutputArray
     *   InputArrayOfArrays, OutputArrayOfArrays, InputOutputArrayOfArrays
     * It holds the Array data until destruction.
     * Array defaults to cv::Mat for *Array and std::vector<cv::Mat> for *Arrays
     */

    namespace LUA_MODULE_NAME {
        template<typename Array, bool is_arrays_type>
        class _OptionalArray {
        public:
            _OptionalArray();
            ~_OptionalArray();

            _OptionalArray(_OptionalArray& other);
            _OptionalArray(_OptionalArray&& other) noexcept;
            _OptionalArray(const _OptionalArray& other) = delete;

            _OptionalArray& operator=(_OptionalArray& other);
            _OptionalArray& operator=(_OptionalArray&& other) noexcept;
            _OptionalArray& operator=(const _OptionalArray& other) = delete;

            // Array parameter default value
            // 
            // cv.omnidir.undistortImage void 
            //     InputArray distorted 
            //     OutputArray undistorted /O
            //     InputArray K 
            //     InputArray D 
            //     InputArray xi 
            //     int flags 
            //     InputArray Knew cv::noArray()
            //     Size new_size Size()/C; /Ref
            //     InputArray R Mat::eye(3, 3, CV_64F)
            template<typename T>
            typename std::enable_if<!std::is_same_v<T, _OptionalArray>, _OptionalArray&>::type operator=(T& value) {
                reset(value);
                return *this;
            }

            _OptionalArray(lua_State* L, int index, bool& is_valid, const bool nd_mat = false);

            void reset();

            operator bool() const {
                return static_cast<bool>(m_ptr);
            }

            decltype(auto) get() {
                return m_ptr.get();
            }

            decltype(auto) operator*() {
                if (!m_ptr) {
                    initialize();
                }
                return m_ptr.operator*();
            }

            const int index() const {
                return m_index;
            }

            const void* data() const {
                return m_data;
            }

            const bool is_shared_ptr() const {
                return m_is_shared_ptr;
            }

        private:
            void initialize();
            void free();

            template<typename T>
            void reset(T& value, bool shared = false);

            template<typename T>
            void reset(T&& value);

            int m_index { -1 };
            bool m_shared { false };
            void* m_data { nullptr };
            bool m_is_shared_ptr { false };
            std::shared_ptr<Array> m_ptr;
        };
    }
`.replace(/^ {4}/mg, "").trim().replace(/[^\S\n]+$/mg, "").replaceAll(" ".repeat(4), "\t");

const impl = `
    #include <lua_bridge_arrays.hpp>

    namespace LUA_MODULE_NAME {
        template<typename Array, bool is_arrays_type>
        _OptionalArray<Array, is_arrays_type>::_OptionalArray() {
            // Nothing to do
        }

        template<typename Array, bool is_arrays_type>
        _OptionalArray<Array, is_arrays_type>::~_OptionalArray() {
            free();
        }

        template<typename Array, bool is_arrays_type>
        _OptionalArray<Array, is_arrays_type>::_OptionalArray(_OptionalArray<Array, is_arrays_type>& other) {
            *this = other;
        }

        template<typename Array, bool is_arrays_type>
        _OptionalArray<Array, is_arrays_type>::_OptionalArray(_OptionalArray<Array, is_arrays_type>&& other) noexcept {
            *this = std::move(other);
        }

        template<typename Array, bool is_arrays_type>
        _OptionalArray<Array, is_arrays_type>& _OptionalArray<Array, is_arrays_type>::operator=(_OptionalArray<Array, is_arrays_type>& other) {
            free();

            switch (other.m_index) {
                ${ types.map((type, i) => `
                case ${ i }:
                    ${ constexprWrap(type, 20, `
                        ${ !primitiveTypes.has(type) ? `
                            if (other.m_is_shared_ptr) {
                                reset(*static_cast<std::shared_ptr<${ type }>*>(other.m_data));
                            }
                        `.replace(/^ {4}/mg, "").trim() : "" }
                        reset(*static_cast<${ type }*>(other.m_data));
                    `.replace(/^ {4}/mg, "").trim()) }
                    break;
                `.trim()).join(`\n${ " ".repeat(16) }`) }
                default:
                    // Nothing to do
                    break;
            }

            return *this;
        }

        // https://stackoverflow.com/questions/6687388/why-do-some-people-use-swap-for-move-assignments#answer-6687520
        template<typename Array, bool is_arrays_type>
        _OptionalArray<Array, is_arrays_type>& _OptionalArray<Array, is_arrays_type>::operator=(_OptionalArray<Array, is_arrays_type>&& other) noexcept {
            // 1. Destroy visible resources
            free();

            // 2. Move assign all bases and members.
            m_index = other.m_index;
            m_shared = other.m_shared;
            m_data = other.m_data;
            m_is_shared_ptr = other.m_is_shared_ptr;
            m_ptr = std::move(other.m_ptr);

            // 3. If the move assignment of bases and members didn't,
            //           make the rhs resource-less, then make it so.
            other.m_index = -1;
            other.m_shared = false;
            other.m_data = nullptr;
            other.m_is_shared_ptr = false;

            return *this;
        }

        template<typename Array, bool is_arrays_type>
        _OptionalArray<Array, is_arrays_type>::_OptionalArray(lua_State* L, int index, bool& is_valid, const bool nd_mat) {
            if (lua_isnil(L, index)) {
                is_valid = true;
                return;
            }

            if constexpr (is_arrays_type) {
                if (nd_mat) {
                    ${ Array.from(ndArraySupport).map(type => `
                        auto value = lua_to(L, index, static_cast<${ type }*>(nullptr), is_valid);
                        if (is_valid) {
                            std::vector<${ type }> vec(1);
                            vec.front() = extract_holder(value, static_cast<${ type }*>(nullptr));
                            reset(std::move(vec));
                            return;
                        }
                    `.replace(/^ {4}/mg, "").trim()).join(`\n\n${ " ".repeat(20) }`) }
                }
            }

            if (lua_isuserdata(L, index) && lua_getmetatable(L, index)) {
                const auto mt_pointer = lua_topointer(L, -1);
                lua_pop(L, 1);

                auto context = get_context_from_upvalue(L);
                auto mt_index = context->index_of<_OptionalArray<Array, is_arrays_type>>(mt_pointer);
                is_valid = mt_index != -1;

                if (is_valid) {
                    switch(mt_index) {
                        case 0:
                            reset(*static_cast<std::shared_ptr<Array>*>(lua_touserdata(L, index)), true);
                            return;
                        ${ types.filter(type => !luaTypes.test(type)).map((type, i) => `
                        case ${ i + 1 }:
                            ${ constexprWrap(type, 28, `
                                reset(*static_cast<std::shared_ptr<${ type }>*>(lua_touserdata(L, index)), true);
                                return;
                            `.replace(/^ {4}/mg, "").trim(), "is_valid = false;\nbreak;") }
                        `.trim()).join(`\n${ " ".repeat(24) }`) }
                    }
                }

                return;
            }

            ${ types.filter(type => luaTypes.test(type) || type.startsWith("std::vector<")).map(type => constexprWrap(type, 12, `
            {
                auto value = lua_to(L, index, static_cast<${ type }*>(nullptr), is_valid);
                if (is_valid) {
                    reset(value);
                    return;
                }
            }`.trim())).join(`\n\n${ " ".repeat(12) }`) }

            is_valid = false;
        }

        template<typename Array, bool is_arrays_type>
        void _OptionalArray<Array, is_arrays_type>::initialize() {
            if constexpr (is_arrays_type) {
                reset(std::vector<cv::Mat>());
            }
            else {
                reset(cv::Mat());
            }
        }

        template<typename Array, bool is_arrays_type>
        void _OptionalArray<Array, is_arrays_type>::free() {
            if (m_ptr) {
                m_ptr.reset();
            }

            if (!m_shared && m_data) {
                switch (m_index) {
                    ${ types.map((type, i) => `
                    case ${ i }:
                        ${ constexprWrap(type, 24, !primitiveTypes.has(type) ? `
                            if (m_is_shared_ptr) {
                                delete static_cast<std::shared_ptr<${ type }>*>(m_data);
                            } else {
                                delete static_cast<${ type }*>(m_data);
                            }
                        `.replace(/^ {4}/mg, "").trim() : `delete static_cast<${ type }*>(m_data);`) }
                        break;
                    `.trim()).join(`\n${ " ".repeat(20) }`) }
                    default:
                        // Nothind do do
                        break;
                }
            }

            m_index = -1;
            m_shared = false;
            m_data = nullptr;
            m_is_shared_ptr = false;
        }

        template<typename Array, bool is_arrays_type>
        void _OptionalArray<Array, is_arrays_type>::reset() {
            free();
        }

        template<typename Array, bool is_arrays_type>
        template<typename T>
        void _OptionalArray<Array, is_arrays_type>::reset(T& value, bool shared) {
            // reset(T& value);
            // m_data is a copy of value
            // m_ptr = std::make_shared<Array>(m_data);
            // m_index = TypeIndex
            // m_is_shared_ptr = false

            // reset(std::shared_ptr<T>& value);
            // m_data is a copy of shared_ptr
            // m_ptr = std::make_shared<Array>(*m_data);
            // m_index = TypeIndex
            // m_is_shared_ptr = true

            ${ types.map((type, i) => `
                if constexpr (${ constexprRestirction(type, `std::is_same_v<T, ${ type }>`) }) {
                    auto pp = new T(value);
                    m_data = pp;
                    m_index = ${ i };
                    m_is_shared_ptr = false;
                    m_ptr = std::make_shared<Array>(*pp);
                }
                ${ !primitiveTypes.has(type) ? `
                    else if constexpr (${ constexprRestirction(type, `std::is_same_v<T, std::shared_ptr<${ type }>>`) }) {
                        m_shared = shared;
                        m_data = shared ? &value : new T(value);
                        m_index = ${ i };
                        m_is_shared_ptr = true;
                        m_ptr = std::make_shared<Array>(*value);
                    }
                `.replace(/^ {4}/mg, "").trim() : "" }
            `.replace(/^ {4}/mg, "").trim()).join(`\n${ " ".repeat(12) }else `) }
            else  if constexpr (std::is_same_v<T, std::shared_ptr<Array>>) {
                m_ptr = value;
            }
            else {
                static_assert(!std::is_same_v<T, T>, "Unsupported type");
            }
        }

        template<typename Array, bool is_arrays_type>
        template<typename T>
        void _OptionalArray<Array, is_arrays_type>::reset(T&& value) {
            // reset(T&& value);
            // m_data is a move of value
            // m_ptr = std::make_shared<Array>(m_data);
            // m_index = TypeIndex
            // m_is_shared_ptr = false

            // reset(std::shared_ptr<T>&& value);
            // m_data is a copy of shared_ptr
            // m_ptr = std::make_shared<Array>(*m_data);
            // m_index = TypeIndex
            // m_is_shared_ptr = true

            ${ types.map((type, i) => `
                if constexpr (${ constexprRestirction(type, `std::is_same_v<T, ${ type }>`) }) {
                    auto pp = new T(std::move(value));
                    m_data = pp;
                    m_index = ${ i };
                    m_is_shared_ptr = false;
                    m_ptr = std::make_shared<Array>(*pp);
                }
                ${ !primitiveTypes.has(type) ? `
                    else if constexpr (${ constexprRestirction(type, `std::is_same_v<T, std::shared_ptr<${ type }>>`) }) {
                        auto pp = new T(std::move(value));
                        m_data = pp;
                        m_index = ${ i };
                        m_is_shared_ptr = true;
                        m_ptr = std::make_shared<Array>(**pp);
                    }
                `.replace(/^ {4}/mg, "").trim() : "" }
            `.replace(/^ {4}/mg, "").trim()).join(`\n${ " ".repeat(12) }else `) }
            else  if constexpr (std::is_same_v<T, std::shared_ptr<Array>>) {
                m_ptr = std::move(value);
            }
            else {
                static_assert(!std::is_same_v<T, T>, "Unsupported type");
            }
        }

        template<typename Array, bool is_arrays_type>
        void lua_push(lua_State* L, const _OptionalArray<Array, is_arrays_type>& opt_array) {
            switch (opt_array.index()) {
                ${ types.map((type, i) => `
                case ${ i }:
                    ${ !primitiveTypes.has(type) ? `
                        if (opt_array.is_shared_ptr()) {
                            lua_push(L, *static_cast<const std::shared_ptr<${ type }>*>(opt_array.data()));
                            break;
                        }
                    `.replace(/^ {4}/mg, "").trim() : "" }
                    lua_push(L, *static_cast<const ${ type }*>(opt_array.data()));
                    break;
                `.trim()).join(`\n${ " ".repeat(16) }`) }
                default:
                    lua_pushnil(L);
            }
        }

        template<typename Array, bool is_arrays_type>
        void _register_OptionArray(lua_State* L) {
            auto context = get_context_from_registry(L);
            context->set_derives<_OptionalArray<Array, is_arrays_type>>({
                context->get_metatable_pointer<Array>(),
                ${ types.filter(type => !luaTypes.test(type)).map((type, i) => `context->get_metatable_pointer<${ type }>()`).join(`,\n${ " ".repeat(16) }`) }
            });
        }

        void register_OptionArray(lua_State* L) {
            _register_OptionArray<cv::_InputArray, false>(L);
            _register_OptionArray<cv::_OutputArray, false>(L);
            _register_OptionArray<cv::_InputOutputArray, false>(L);

            _register_OptionArray<cv::_InputArray, true>(L);
            _register_OptionArray<cv::_OutputArray, true>(L);
            _register_OptionArray<cv::_InputOutputArray, true>(L);
        }

        // Template instantiation to force template definition in this file
        // since template declaration is in a header

        template class _OptionalArray<cv::_InputArray, false>;
        template class _OptionalArray<cv::_OutputArray, false>;
        template class _OptionalArray<cv::_InputOutputArray, false>;

        template class _OptionalArray<cv::_InputArray, true>;
        template class _OptionalArray<cv::_OutputArray, true>;
        template class _OptionalArray<cv::_InputOutputArray, true>;

        // Array parameter default value
        // 
        // cv.omnidir.undistortImage void 
        //     InputArray distorted 
        //     OutputArray undistorted /O
        //     InputArray K 
        //     InputArray D 
        //     InputArray xi 
        //     int flags 
        //     InputArray Knew cv::noArray()
        //     Size new_size Size()/C; /Ref
        //     InputArray R Mat::eye(3, 3, CV_64F)
        template void _OptionalArray<cv::_InputArray, false>::reset<cv::Mat>(cv::Mat&, bool);

        template void lua_push<cv::_InputArray, false>(lua_State* L, const _OptionalArray<cv::_InputArray, false>& opt_array);
        template void lua_push<cv::_OutputArray, false>(lua_State* L, const _OptionalArray<cv::_OutputArray, false>& opt_array);
        template void lua_push<cv::_InputOutputArray, false>(lua_State* L, const _OptionalArray<cv::_InputOutputArray, false>& opt_array);

        template void lua_push<cv::_InputArray, true>(lua_State* L, const _OptionalArray<cv::_InputArray, true>& opt_array);
        template void lua_push<cv::_OutputArray, true>(lua_State* L, const _OptionalArray<cv::_OutputArray, true>& opt_array);
        template void lua_push<cv::_InputOutputArray, true>(lua_State* L, const _OptionalArray<cv::_InputOutputArray, true>& opt_array);
    }

`.replace(/^ {4}/mg, "").trim().replace(/[^\S\n]+$/mg, "").replaceAll(" ".repeat(4), "\t");

const output = sysPath.resolve(__dirname, "..");

FileUtils.writeFiles(new Map([
    [sysPath.join(output, "src/include/lua_bridge_arrays.hdr.hpp"), hdr],
    [sysPath.join(output, "src/include/lua_bridge_arrays.hpp"), hdr_impl],
    [sysPath.join(output, "src/lua_bridge_arrays.cpp"), impl],
    [sysPath.join(output, "generator/vectors.js"), `module.exports = ${ JSON.stringify(knownArrayTypes, null, 4) };`],
]), {
    output
}, err => {
    if (err) {
        throw err;
    }
});
