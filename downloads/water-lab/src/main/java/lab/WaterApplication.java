package lab;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.*;

@SpringBootApplication
@RestController
public class WaterApplication {
    public static void main(String[] args) {
        SpringApplication.run(WaterApplication.class, args);
    }

    @GetMapping("/hello")
    public String hello(@RequestParam(defaultValue = "王工") String name) {
        return "你好，" + name;
    }
}
