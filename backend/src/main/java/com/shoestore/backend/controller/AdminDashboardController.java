package com.shoestore.backend.controller;

import com.shoestore.backend.dto.request.DashboardRequest;
import com.shoestore.backend.dto.response.DashboardResponse;
import com.shoestore.backend.service.DashboardService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/dashboard")
public class AdminDashboardController {
	private final DashboardService dashboard;

	public AdminDashboardController(DashboardService dashboard) {
		this.dashboard = dashboard;
	}

	@GetMapping
	public DashboardResponse stats(@ModelAttribute DashboardRequest request) {
		return dashboard.stats(request);
	}
}
