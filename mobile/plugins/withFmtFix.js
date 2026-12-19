const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('@expo/config-plugins');

const MARKER = '# Kaasu Xcode 26 fmt consteval fix';

const PODFILE_SNIPPET = `
  ${MARKER}
  installer.pods_project.targets.each do |target|
    if target.name == 'fmt'
      target.build_configurations.each do |build_config|
        build_config.build_settings['CLANG_CXX_LANGUAGE_STANDARD'] = 'c++17'
        defs = build_config.build_settings['GCC_PREPROCESSOR_DEFINITIONS'] || ['$(inherited)']
        defs = [defs] if defs.is_a?(String)
        unless defs.any? { |d| d.include?('FMT_USE_CONSTEVAL') }
          defs << 'FMT_USE_CONSTEVAL=0'
        end
        build_config.build_settings['GCC_PREPROCESSOR_DEFINITIONS'] = defs
      end
    end
  end
  ['base.h', 'core.h'].each do |header_name|
    fmt_header = File.join(installer.sandbox.root, 'fmt', 'include', 'fmt', header_name)
    if File.exist?(fmt_header)
      content = File.read(fmt_header)
      patched = content.gsub(/#\\s*define\\s+FMT_USE_CONSTEVAL\\s+1/, '# define FMT_USE_CONSTEVAL 0')
      if patched != content
        File.chmod(0644, fmt_header)
        File.write(fmt_header, patched)
      end
    end
  end
`;

module.exports = function withFmtFix(config) {
  return withDangerousMod(config, [
    'ios',
    async (modConfig) => {
      const podfilePath = path.join(modConfig.modRequest.platformProjectRoot, 'Podfile');
      if (!fs.existsSync(podfilePath)) {
        return modConfig;
      }
      let podfile = fs.readFileSync(podfilePath, 'utf8');
      if (podfile.includes(MARKER)) {
        return modConfig;
      }

      const postInstallRegex = /(post_install\s+do\s+\|installer\|[^\n]*\n)/;
      if (postInstallRegex.test(podfile)) {
        podfile = podfile.replace(postInstallRegex, (match) => `${match}${PODFILE_SNIPPET}\n`);
      } else {
        podfile += `\npost_install do |installer|\n${PODFILE_SNIPPET}\nend\n`;
      }

      fs.writeFileSync(podfilePath, podfile, 'utf8');
      return modConfig;
    },
  ]);
};
