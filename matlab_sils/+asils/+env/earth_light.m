function tau = earth_light(q, r, sun_rel, p_sun, jd, facets, src)
%ASILS.ENV.EARTH_LIGHT  The Earth's radiation torque [N m, body]: its albedo and infrared on the faces, from src
%   (env_erp_torque_source: 1 Knocke's rings, 0 the point at the nadir), on the UTC Julian date jd. env's method
%   (radiation's earth_light_torque, S12.10a, E13), generated from the design into +asils/+models; the run takes it at each
%   environment refresh with that refresh's attitude and holds it to the next (the engine's torques::earth_light).
%   Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
    tau = asils.models.radiation.earth_light_torque(asils.la.dcm(q), r, sun_rel, p_sun, jd, facets, src);
end
