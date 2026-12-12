const version = process.env.npm_package_version || require("../package.json").version;
exports.version = version;

const VERSION_RELEASE_INDEX = 3;
const VERSION_PARTS = 4; // <major>.<minor>.<patch>.<release>

const versions = (() => {
    const semvers = [];

    for (let i = 0, last_index = 0, pre_realease = false; i <= version.length; i++) {
        if (i === version.length || version[i] === "." || !pre_realease && version[i] === "-") {
            if (pre_realease && semvers.length < VERSION_RELEASE_INDEX) {
                for (let j = semvers.length; j < VERSION_RELEASE_INDEX; j++) {
                    semvers[j] = "0";
                }
            }

            if (i !== version.length && version[i] === "-") {
                pre_realease = true;
            }

            const part = version.slice(last_index, i);
            if (!/^\d+$/.test(part)) {
                break;
            }

            semvers.push(part);
            last_index = i + 1;
        }
    }

    return semvers;
})();

if (versions.length > VERSION_PARTS) {
    versions.length = VERSION_PARTS;
}

for (let i = versions.length; i < VERSION_PARTS; i++) {
    versions[i] = 0;
}

exports.versions = versions;
