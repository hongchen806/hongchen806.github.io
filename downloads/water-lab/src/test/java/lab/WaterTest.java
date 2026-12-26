package lab;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties={"spring.datasource.url=jdbc:h2:mem:test;MODE=MySQL",
    "spring.datasource.username=sa","spring.datasource.password=","spring.sql.init.mode=always"})
@AutoConfigureMockMvc
class WaterTest {
    @Autowired SampleService service;
    @Autowired MockMvc mvc;

    @Test void rollback() {
        assertThrows(ResponseStatusException.class, () ->
            service.addPair(2, 1699999700000L, BigDecimal.ONE, BigDecimal.TEN));
        assertEquals(1, service.list(2, 10).size());
    }

    @Test void api() throws Exception {
        mvc.perform(get("/hello")).andExpect(content().string("你好，王工"));
        mvc.perform(get("/readings?station=1&limit=0")).andExpect(status().isBadRequest());
        String body = "{\"station\":1,\"ts\":1700000900000,\"temp\":22}";
        mvc.perform(post("/readings").contentType("application/json").content(body))
            .andExpect(status().isCreated());
        mvc.perform(post("/readings").contentType("application/json").content(body))
            .andExpect(status().isConflict());
        mvc.perform(get("/readings?station=1")).andExpect(jsonPath("$[0].temp").value(22.0));
        long id = service.list(1,1).get(0).id();
        String url = "/readings/" + id + "/temperature";
        String change = "{\"rev\":0,\"temp\":22.5}";
        mvc.perform(put(url).contentType("application/json").content(change))
            .andExpect(status().isNoContent());
        mvc.perform(put(url).contentType("application/json").content(change))
            .andExpect(status().isConflict());
        mvc.perform(delete("/readings/" + id)).andExpect(status().isNoContent());
        assertEquals(2, service.list(1,10).size());
    }
}
