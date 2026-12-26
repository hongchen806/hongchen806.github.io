INSERT INTO station(id, name) VALUES (1, 'A'), (2, 'B'), (3, 'C');
INSERT INTO reading(station_id, ts, temp) VALUES
    (2, 1700000000000, 18.00),
    (1, 1700000300000, 20.00),
    (1, 1700000600000, 21.00);
