function p = platform()
%ASILS.UTIL.PLATFORM  This computer's system, named as the twin's zip names its programs' folders (bin/<platform>/,
%   the same names as the Python package's): windows-x86_64, linux-x86_64, macos-arm64 or macos-x86_64. '' for any
%   other system (the zip carries no engine for it: set ADCS_BIN and TNDB_BIN).
%   Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
    if exist('OCTAVE_VERSION', 'builtin'), a = lower(computer()); else, a = lower(computer('arch')); end
    arm = ~isempty(regexp(a, '^(aarch64|arm64)|maca64', 'once'));
    x64 = ~isempty(regexp(a, '^x86_64|win64|glnxa64|maci64', 'once'));
    if ispc && x64
        p = 'windows-x86_64';
    elseif ismac && arm
        p = 'macos-arm64';
    elseif ismac && x64
        p = 'macos-x86_64';
    elseif isunix && ~ismac && x64
        p = 'linux-x86_64';
    else
        p = '';
    end
end
