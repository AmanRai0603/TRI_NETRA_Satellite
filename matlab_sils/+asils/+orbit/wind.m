function w = wind(W, C, r)
%ASILS.ORBIT.WIND  The thermospheric wind [m/s] in J2000 at r (ECI) of the Earth frame C (r_ecef = C r): env_wind_model's wind_eci
%   at the point's geodetic latitude and longitude, the world's scale and Kp (the engine's adcs-pop World::wind); zero for a world
%   with no wind (scale 0, the default of a world).
%   Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
    if W.wind_scale == 0, w = zeros(3, 1); return, end
    [lat, lon, ~] = asils.models.geodesy.geodetic_wgs84(asils.la.mv(C, r));
    w = asils.models.windmodel.wind_eci(C, lat, lon, W.wind_kp, W.wind_scale);
end
