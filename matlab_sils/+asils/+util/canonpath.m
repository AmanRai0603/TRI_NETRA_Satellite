function p = canonpath(p)
%ASILS.UTIL.CANONPATH  A file's or folder's one name, to compare two names of it: '/' between folders, and on Windows
%   the long name of each folder (Windows writes a temporary folder by its short name, RUNNER~1, or by its long one, and
%   GNU Octave's which gives the long one) in one case. GNU Octave's canonicalize_file_name; Java's getCanonicalPath in
%   MATLAB. A name that cannot be resolved is kept as given.
%   asils.util.canonpath('C:\Users\RUNNER~1\AppData\Local\Temp\x')   % 'c:/users/runneradmin/appdata/local/temp/x'
%   Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
    if exist('OCTAVE_VERSION', 'builtin')
        [c, st] = canonicalize_file_name(p);
        if st == 0, p = c; end
    elseif usejava('jvm')
        p = char(java.io.File(p).getCanonicalPath());
    end
    p = strrep(p, '\', '/');
    if ispc, p = lower(p); end
end
